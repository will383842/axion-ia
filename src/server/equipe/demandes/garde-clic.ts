/**
 * Le bouton « Je prends cette demande » (offre de priorité, décision du 17/12/2026).
 *
 * Règles :
 *  · l'acceptation est REFUSÉE côté serveur dès que l'heure limite de l'offre est atteinte
 *    (`maintenant >= gardeJusquAt`), même si le passage planifié n'a pas encore rendu l'offre caduque ;
 *  · l'acceptation VAUT DÉCLARATION (art. 3.2 du contrat) : elle crée la présentation « reservee » datée de la réception
 *    et la réservation provisoire (60 jours ; 6 mois si rendez-vous ou commande : cycle existant de la présentation) ;
 *  · concurrence acceptation / caducité : même ligne, deux écritures conditionnelles opposées
 *    (`gardeJusquAt > / <= maintenant`), Postgres n'en laisse passer qu'une ; la présentation n'est créée que si
 *    l'acceptation a gagné, dans la MÊME transaction sérialisable, avec le même verrou par SIREN que l'affectation forcée ;
 *  · idempotent : un second clic rend « déjà noté », aucune seconde ligne de réservation ;
 *  · si la réservation ne peut pas naître (pas de SIREN, une autre personne occupe déjà l'entreprise, fiche client
 *    incomplète), l'acceptation est REFUSÉE avec un message vrai, et rien n'est écrit : jamais un « réservée »
 *    affiché sans réservation. L'offre suit alors son cours (caduque, prise en charge par la Société) sans conséquence.
 *
 * Aucun e-mail ni aucune vérification auprès du client. Derrière `equipe.garde_demandes`. Les coordonnées du client ne
 * sortent ni dans un journal ni dans un message.
 */
import { enregistrerEtablissement } from "@/features/apporteurs-reseau/etablissement-presentation";
import { lireAvenantEnregistre } from "@/features/apporteurs-reseau/avenant/depot";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { finReservation, regleDe } from "@/features/apporteurs-reseau/regle-attribution";
import {
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "@/features/apporteurs-reseau/serialisation";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { ISSUE_ACCEPTEE, REGIME_GARDE } from "./garde-repository";
import { gardeActive } from "./garde";
import { occupeeParUnAutre } from "./garde-occupation";

export const ISSUES_CLIC = [ISSUE_ACCEPTEE] as const;
export type IssueClic = (typeof ISSUES_CLIC)[number];

export const MESSAGE_APRES_HEURE =
  "L'offre est terminée : Axion-IA.com s'occupe de cette demande. Une question ? Répondez à l'e-mail reçu.";
export const MESSAGE_DEJA = "Vous avez déjà pris cette demande.";
export const MESSAGE_REFUS = "Cette réponse n'a pas pu être enregistrée.";
export const MESSAGE_NON_RESERVABLE =
  "Cette demande ne peut pas être prise ici : Axion-IA.com s'en occupe.";

type Raison = "apres_heure" | "refus" | "indisponible" | "non_reservable";

export type ResultatClicGarde =
  | { ok: true; deja: false }
  | { ok: true; deja: true }
  | { ok: false; raison: Raison; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const refus = (raison: Raison): ResultatClicGarde => ({
  ok: false,
  raison,
  message:
    raison === "apres_heure"
      ? MESSAGE_APRES_HEURE
      : raison === "non_reservable"
        ? MESSAGE_NON_RESERVABLE
        : MESSAGE_REFUS,
});

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Signal interne : annule la transaction (rien n'est écrit) et porte la raison du refus. */
class RefusClic extends Error {
  constructor(readonly raison: "apres_heure" | "refus" | "deja" | "non_reservable") {
    super(raison);
  }
}

export interface EntreeClicGarde {
  demandeId: string;
  /** Identifiant de l'apporteur DÉJÀ authentifié par son lien (jamais lu dans le formulaire). */
  apporteurId: string;
  issue: IssueClic;
  maintenant?: Date;
}

export async function enregistrerClicGarde(e: EntreeClicGarde): Promise<ResultatClicGarde> {
  const maintenant = e.maintenant ?? new Date();
  try {
    if (!(await gardeActive())) return refus("indisponible");
    if (!ISSUES_CLIC.includes(e.issue)) return refus("refus");
    return await accepterOffre(e.demandeId, e.apporteurId, maintenant);
  } catch (err) {
    if (codeAbsent(err)) return refus("indisponible");
    console.error("[demandes-garde] acceptation non enregistrée");
    return refus("refus");
  }
}

async function accepterOffre(
  demandeId: string,
  apporteurId: string,
  maintenant: Date,
): Promise<ResultatClicGarde> {
  try {
    await avecRelanceSerialisation(() =>
      prisma.$transaction(async (tx) => {
        const d = await tx.teamMemberDemande.findFirst({
          where: { id: demandeId, apporteurId, regime: REGIME_GARDE },
          select: {
            id: true,
            memberId: true,
            siret: true,
            siren: true,
            submissionId: true,
            creeAt: true,
            gardeJusquAt: true,
            rappelPersonneAt: true,
            repriseAt: true,
            presentationId: true,
          },
        });
        if (!d || !d.gardeJusquAt) throw new RefusClic("refus");
        if (d.rappelPersonneAt) throw new RefusClic("deja");
        if (d.repriseAt || d.gardeJusquAt.getTime() <= maintenant.getTime()) {
          throw new RefusClic("apres_heure");
        }

        // L'acceptation gagne ou perd ICI : même ligne que la reprise du passage, conditions opposées.
        const n = await tx.teamMemberDemande.updateMany({
          where: {
            id: demandeId,
            apporteurId,
            regime: REGIME_GARDE,
            rappelPersonneAt: null,
            repriseAt: null,
            gardeJusquAt: { gt: maintenant },
          },
          data: {
            rappelPersonneAt: maintenant,
            rappelPersonneIssue: ISSUE_ACCEPTEE,
          },
        });
        if (n.count !== 1) throw new RefusClic("apres_heure");

        await tx.teamMemberSuivi.create({
          data: {
            demandeId,
            memberId: d.memberId,
            apporteurId,
            geste: "joint",
            gesteAt: maintenant,
          },
        });

        // L'acceptation vaut déclaration : sans réservation possible, rien n'est écrit (la transaction est annulée).
        if (!d.siren) throw new RefusClic("non_reservable");
        if (!d.presentationId && !(await reserver(tx, d, apporteurId, maintenant))) {
          throw new RefusClic("non_reservable");
        }
      }, OPTIONS_SERIALIZABLE),
    );
  } catch (err) {
    if (err instanceof RefusClic) {
      if (err.raison === "deja") return { ok: true, deja: true };
      return refus(err.raison);
    }
    throw err;
  }
  await trace(demandeId, apporteurId, "demande.offre_acceptee", {});
  return { ok: true, deja: false };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function reserver(
  tx: Tx,
  d: {
    id: string;
    siret: string | null;
    siren: string | null;
    submissionId: string;
    creeAt: Date;
  },
  apporteurId: string,
  maintenant: Date,
): Promise<boolean> {
  const siren = d.siren as string;
  // MÊME verrou que `creerPresentation`, `prendreEnCharge` et l'affectation forcée, en première requête.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;

  const siennes = await tx.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: { id: true },
  });
  if (siennes.length > 0) {
    // Déjà réservée ou suivie par cet apporteur : aucune seconde présentation, la réservation existe.
    return true;
  }

  // Le conflit avec une autre personne est tranché à la réception (`poserGarde`). Si une autre occupation est apparue
  // entre-temps, l'offre ne peut pas être acceptée : refus sans aucune conséquence pour l'apporteur.
  if (await occupeeParUnAutre(tx, { siren, siret: d.siret, apporteurId, maintenant })) return false;

  const s = await tx.submission.findUnique({
    where: { id: d.submissionId },
    select: { companyName: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
  const email = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
  const denomination = (s?.companyName ?? "").trim();
  // Fiche client incomplète : la réservation ne peut pas naître, l'acceptation est refusée sans conséquence.
  if (!s || !nom || !EMAIL.test(email) || !denomination) return false;

  const recueAt = d.creeAt; // la réception, jamais l'heure du clic (finReservation se recalcule depuis `recueAt`).
  const c = await tx.presentationEntreprise.create({
    data: {
      apporteurId,
      siren,
      statut: "reservee",
      denomination: denomination.slice(0, 250),
      personneNom: encryptPii(nom),
      personneEmail: encryptPii(email),
      personneEmailHash: hashEmailForLookup(email) || null,
      personneTelephone: s.contactPhone ? encryptPii(decryptPii(s.contactPhone).trim()) : null,
      recueAt,
      note: "Offre acceptée par l'apporteur",
    },
    select: { id: true },
  });
  if (d.siret) await enregistrerEtablissement(c.id, d.siret, false, tx);

  const signature = (
    await tx.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    })
  )?.signatureApporteur;
  const avenant = await lireAvenantEnregistre(apporteurId).catch(() => null);
  const regle = regleDe(signature, validationParRendezVousActive(), avenant, maintenant);
  if (regle === "rendez_vous") {
    await tx.presentationReservation.create({
      data: {
        presentationId: c.id,
        regle: "rendez_vous",
        reserveeJusquAt: finReservation(recueAt),
      },
    });
  }
  await tx.teamMemberDemande.updateMany({
    where: { id: d.id, apporteurId, presentationId: null },
    data: { presentationId: c.id },
  });
  return true;
}

async function trace(
  demandeId: string,
  apporteurId: string,
  action: string,
  details: { [k: string]: string | number | boolean | null },
): Promise<void> {
  try {
    const d = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId },
      select: { memberId: true },
    });
    if (!d) return;
    await prisma.teamMemberEvent.create({
      data: {
        memberId: d.memberId,
        action,
        actor: "collaborateur",
        details: { demandeId, ...details },
      },
    });
  } catch {
    // La trace manque, le fait est écrit : on ne défait rien.
  }
}
