/**
 * Demande d'avis à un CLIENT après la fin d'une prestation (lot L10 du chantier « Avis »).
 *
 * DÉCISION DE WILL (plan §7 C10, annule §3.8 pour les clients) : la demande part
 * AUTOMATIQUEMENT, SANS validation avant envoi (ni corbeille, ni `exigerValidation`) ; Will
 * ne valide que la PUBLICATION de l'avis (tout avis arrive en `pending`).
 *
 * Ce service CRÉE la ligne d'invitation et rien d'autre : aucun envoi immédiat. L'envoi à J+3
 * (puis la relance unique à J+10) est fait par le balayage quotidien du lot L8, qui lit les
 * lignes `envoyee_at IS NULL` créées depuis ≥ 3 jours (`DELAI_ENVOI_CLIENT_JOURS`).
 *
 * Garde-fous (tous testés) :
 *   - interrupteur `avis.demandes.clients` éteint → rien ; événement antérieur à la date
 *     d'allumage → rien (aucune rétroactivité, M08 : mesurée sur la date du SIGNAL) ;
 *   - une seule demande par prestation (clé unique sur le devis, quel que soit le signal) ;
 *   - au plus une demande par adresse sur 90 jours (C11) ;
 *   - jamais une adresse déjà marquée « Ne pas solliciter » (remise contre témoignage, client
 *     qui refuse, litige) ;
 *   - jamais un financeur : le destinataire est le commanditaire du devis (M05) ;
 *   - sans adresse : raison `aucune_adresse` (M06), visible en console.
 * `manuel` (bouton de la fiche devis) suit le MÊME interrupteur : canal éteint → refus net (aucune
 * ligne créée, sinon elle expirerait sans bruit après l'allumage) ; canal allumé → la demande part
 * à J+3 avec le balayage, comme les autres. La date du signal vaut « maintenant ».
 */

import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { encryptPii, decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import {
  FENETRE_ADRESSE_JOURS,
  MOTIFS_JAMAIS_RESOLLICITER,
  decisionDemande,
  expireAtInitial,
  offreDepuisDevis,
  type SignalFinPrestation,
} from "@/lib/reviews/demandes";
import type { OffreAvis } from "@/lib/reviews/offres";
import { lireReglageDemandes } from "./demandes-reglages";

export type RaisonSansDemandeClient =
  | "interrupteur_eteint"
  | "avant_activation"
  | "evenement_sans_date"
  | "aucune_adresse"
  | "adresse_deja_sollicitee"
  | "adresse_ne_pas_solliciter"
  | "devis_introuvable";

export type IssueDemandeClient =
  | { statut: "creee"; invitationId: string }
  | { statut: "deja_demandee" }
  | { statut: "refusee"; raison: RaisonSansDemandeClient };

export interface DemandeClient {
  readonly entiteType: string;
  readonly entiteId: string;
  readonly signal: SignalFinPrestation;
  /** Date du SIGNAL de fin de prestation (pas celle du traitement). */
  readonly dateSignal: Date | null;
  readonly email: string | null;
  readonly prenom: string | null;
  readonly entreprise: string | null;
  readonly offre: OffreAvis | null;
  readonly creePar?: string | null;
}

const JOUR_MS = 86_400_000;

export async function demanderAvisClient(
  d: DemandeClient,
  maintenant: Date = new Date(),
): Promise<IssueDemandeClient> {
  const manuel = d.signal === "manuel";
  const decision = decisionDemande(await lireReglageDemandes("clients"), d.dateSignal);
  if (!decision.ok) {
    return { statut: "refusee", raison: decision.raison as RaisonSansDemandeClient };
  }

  const email = normalizeEmail(d.email ?? "");
  const emailHash = hashEmailForLookup(email);
  const emailEnc = encryptPii(email);
  if (!email.includes("@") || !emailHash || !emailEnc) {
    return { statut: "refusee", raison: "aucune_adresse" };
  }

  // Un même devis ne se sollicite qu'une fois, qu'il vienne d'un signal ou du bouton.
  const autre = await prisma.reviewInvitation.findFirst({
    where: { publicCible: "client", entiteType: d.entiteType, entiteId: d.entiteId },
    select: { id: true },
  });
  if (autre) return { statut: "deja_demandee" };

  const interdite = await prisma.reviewInvitation.findFirst({
    where: {
      emailHash,
      revoqueeAt: { not: null },
      revocationMotif: { in: [...MOTIFS_JAMAIS_RESOLLICITER] },
    },
    select: { id: true },
  });
  if (interdite) return { statut: "refusee", raison: "adresse_ne_pas_solliciter" };

  const recente = await prisma.reviewInvitation.findFirst({
    where: {
      emailHash,
      revoqueeAt: null,
      creeAt: { gte: new Date(maintenant.getTime() - FENETRE_ADRESSE_JOURS * JOUR_MS) },
    },
    select: { id: true },
  });
  if (recente) return { statut: "refusee", raison: "adresse_deja_sollicitee" };

  const id = randomUUID();
  const cree = await prisma.reviewInvitation.createMany({
    data: [
      {
        id,
        publicCible: "client",
        motif: manuel ? "manuel" : "prestation_livree",
        entiteType: d.entiteType,
        entiteId: d.entiteId,
        offre: d.offre,
        emailEnc,
        emailHash,
        prenomEnc: d.prenom ? encryptPii(d.prenom) : null,
        entreprise: d.entreprise ? d.entreprise.slice(0, 200) : null,
        dateExperience: d.dateSignal,
        creeAt: maintenant,
        expireAt: expireAtInitial("client", maintenant),
        creePar: d.creePar ?? "automatique",
      },
    ],
    skipDuplicates: true,
  });
  return cree.count === 0 ? { statut: "deja_demandee" } : { statut: "creee", invitationId: id };
}

/**
 * Signal « devis livré » (`marquerDevisLivreAction`) et bouton manuel de la fiche devis.
 * Échec doux côté signal automatique (l'appelant attrape) ; le bouton manuel affiche la raison.
 */
export async function demanderAvisPourDevis(
  devisId: string,
  signal: Extract<SignalFinPrestation, "devis_livre" | "manuel">,
  creePar: string | null,
  maintenant: Date = new Date(),
  /** Adresse saisie à la main en console quand la fiche client n'en a pas (M06). */
  emailManuel: string | null = null,
): Promise<IssueDemandeClient> {
  const devis = await prisma.devis.findUnique({
    where: { id: devisId },
    select: {
      id: true,
      journeeIa: true,
      livreAt: true,
      client: {
        select: {
          contactEmail: true,
          contactPrenom: true,
          contactNom: true,
          raisonSociale: true,
          type: true,
        },
      },
    },
  });
  if (!devis) return { statut: "refusee", raison: "devis_introuvable" };
  const c = devis.client;
  const email = emailManuel?.trim() || (c.contactEmail ? decryptPii(c.contactEmail) : null);
  return demanderAvisClient(
    {
      entiteType: "Devis",
      entiteId: devis.id,
      signal,
      dateSignal: signal === "manuel" ? maintenant : devis.livreAt,
      email: email && isDecryptedEmailUsable(email) ? email : null,
      prenom: c.contactPrenom ?? null,
      entreprise: c.type === "entreprise" ? c.raisonSociale : null,
      offre: offreDepuisDevis({ journeeIa: devis.journeeIa }),
      creePar,
    },
    maintenant,
  );
}

/**
 * Bouton « Ne pas solliciter » (M07) : écarte UNE prestation avec un motif. Crée une invitation
 * déjà révoquée (jamais envoyée) : le devis ne sera plus jamais sollicité et, si l'adresse est
 * connue, plus aucune prestation de cette adresse non plus (`MOTIFS_JAMAIS_RESOLLICITER`).
 */
export async function ecarterPrestation(
  devisId: string,
  motif: "remise_temoignage" | "client_refuse" | "litige" | "autre",
  creePar: string | null,
  maintenant: Date = new Date(),
): Promise<"ecartee" | "deja_traitee" | "devis_introuvable"> {
  const devis = await prisma.devis.findUnique({
    where: { id: devisId },
    select: { id: true, livreAt: true, client: { select: { contactEmail: true } } },
  });
  if (!devis) return "devis_introuvable";
  // Même contrôle que `demanderAvisClient` : si une demande existe déjà pour ce devis (page restée
  // ouverte, demande manuelle créée entre-temps), on ne crée pas de seconde ligne.
  const existante = await prisma.reviewInvitation.findFirst({
    where: { publicCible: "client", entiteType: "Devis", entiteId: devis.id },
    select: { id: true },
  });
  if (existante) return "deja_traitee";
  const brut = devis.client.contactEmail ? decryptPii(devis.client.contactEmail) : null;
  return ecarterParCle({
    entiteType: "Devis",
    entiteId: devis.id,
    email: brut && isDecryptedEmailUsable(brut) ? brut : null,
    dateExperience: devis.livreAt,
    motif,
    creePar,
    maintenant,
  });
}

/**
 * Écarte UNE prestation désignée par sa clé (devis, session, mission, séance, facture…) : crée
 * une invitation déjà révoquée, jamais envoyée. Sans migration : la clé `entiteType/entiteId` est
 * celle que le balayage contrôle avant de créer une demande.
 */
export async function ecarterParCle(p: {
  entiteType: string;
  entiteId: string;
  email: string | null;
  dateExperience: Date | null;
  motif: "remise_temoignage" | "client_refuse" | "litige" | "autre";
  creePar: string | null;
  maintenant?: Date;
}): Promise<"ecartee" | "deja_traitee"> {
  const maintenant = p.maintenant ?? new Date();
  // Même contrôle que `demanderAvisClient` : si une demande existe déjà pour cette prestation (page
  // restée ouverte, demande manuelle créée entre-temps), on ne crée pas de seconde ligne.
  const existante = await prisma.reviewInvitation.findFirst({
    where: { publicCible: "client", entiteType: p.entiteType, entiteId: p.entiteId },
    select: { id: true },
  });
  if (existante) return "deja_traitee";
  const email = p.email ? normalizeEmail(p.email) : "";
  const emailHash =
    (email ? hashEmailForLookup(email) : null) ??
    createHash("sha256").update(`ecarte:${p.entiteType}:${p.entiteId}`).digest("hex");
  const cree = await prisma.reviewInvitation.createMany({
    data: [
      {
        id: randomUUID(),
        publicCible: "client",
        motif: "prestation_livree",
        entiteType: p.entiteType,
        entiteId: p.entiteId,
        emailEnc: (email ? encryptPii(email) : null) ?? "",
        emailHash,
        dateExperience: p.dateExperience,
        creeAt: maintenant,
        expireAt: maintenant,
        revoqueeAt: maintenant,
        revocationMotif: p.motif,
        creePar: p.creePar ?? "console",
      },
    ],
    skipDuplicates: true,
  });
  return cree.count === 0 ? "deja_traitee" : "ecartee";
}
