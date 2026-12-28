/**
 * Réseau d'apporteurs — ce que la console signale avant de répondre à une entreprise présentée
 * (déjà présentée, déjà cliente), et le nom lisible d'un apporteur.
 *
 * ⚠️ Atteint par le WORKER (envoi automatique, lot 4) : AUCUN `server-only`.
 * `presentations.ts` ré-exporte ces noms.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import {
  factureEteinteSansPaiement,
  htCompteSurDevisCents,
} from "@/server/qualiopi/financements/facture-vivante";

import {
  lireEtablissements,
  memePerimetre,
  type Etablissement,
} from "./etablissement-presentation";
import { presentationOccupe, versReservationProvisoire } from "./regle-attribution";
import { ajouterMois } from "./regles";
import { lireIdsEnGrace, lireReservations } from "./reservation-presentation";

export function nomComplet(prenomChiffre: string, nomChiffre: string): string {
  return [decryptPii(prenomChiffre), decryptPii(nomChiffre)].filter(Boolean).join(" ").trim();
}

export type Signalement =
  | {
      type: "deja_presentee";
      apporteur: string;
      statut: "reservee" | "confirmee";
      jusquAu: Date | null;
    }
  | { type: "facture_recente"; nombre: number; posterieureA?: Date; demandeRecueLe?: Date }
  | { type: "devis_recent"; nombre: number; posterieurA?: Date; demandeRecueLe?: Date }
  /** `soldeAnnule` : non facturé SEULEMENT parce qu'une facture non payée a été annulée par avoir. */
  | {
      type: "devis_signe_non_facture";
      nombre: number;
      posterieurA?: Date;
      demandeRecueLe?: Date;
      soldeAnnule?: true;
    }
  /** Fiche client ACTIVE de même SIREN (établissement compris), sans facture récente : indication console seule. */
  | { type: "deja_cliente" };

/**
 * Un signalement qui fait de l'entreprise une entreprise « déjà connue » : tout élément, SAUF ceux postérieurs à la
 * transmission d'une page (E9b, inopposables) ou à la réception d'une demande `appel_v4` (l'équipe juge).
 */
export function signalementDejaConnue(s: Signalement): boolean {
  switch (s.type) {
    case "deja_presentee":
      return false;
    case "facture_recente":
      return s.posterieureA === undefined && s.demandeRecueLe === undefined;
    case "devis_recent":
      return s.posterieurA === undefined && s.demandeRecueLe === undefined;
    case "devis_signe_non_facture":
      // Solde annulé par avoir : à refaire (connue) ou vente annulée (libre, contrat 3.3) ? L'équipe juge.
      return s.posterieurA === undefined && s.demandeRecueLe === undefined && !s.soldeAnnule;
    case "deja_cliente":
      // Indication pour l'équipe (recette lot 2, D2) : le contrat 3.3 ne fait pas d'un client actif sans facture,
      // devis récent ni devis signé une entreprise « connue » ; la règle d'attribution ne change donc pas.
      return false;
  }
}

/**
 * Un devis signé est-il entièrement facturé ? (factures hors avoirs, brouillons et annulées ; l'appelant
 * écarte aussi les factures non payées annulées par avoir, `factureEteinteSansPaiement`)
 */
export function devisSigneNonFacture(d: {
  montantTotalHtCents: number;
  facturesHtCents: readonly number[];
}): boolean {
  const facture = d.facturesHtCents.reduce((s, x) => s + x, 0);
  return facture < d.montantTotalHtCents;
}

const STATUTS_FACTURE_EMISE = ["emise", "partiellement_payee", "en_retard", "payee"] as const;

/** Ce que la console signale avant que Williams réponde. `saufId` : la présentation elle-même. */
export async function lireSignalements(
  siren: string,
  maintenant: Date,
  saufId?: string,
  /** Contrat 2.6 : l'établissement visé ; absent = toute l'entreprise (comportement d'avant). */
  etablissement: Etablissement = { siret: null, entreprise: false, exclus: [] },
  /** E9b : demande venue d'une page ; les devis et factures émis APRÈS cette date sont signalés inopposables. */
  fenetre?: { ouverteAt: Date },
  /**
   * Présentation née d'un contact `appel_v4` déclaré à temps (`lireReceptionAppel`) : les devis, commandes signées
   * et factures POSTÉRIEURS à la réception de la demande sont rendus à part, avec cette date, pour que l'équipe
   * juge ; ils ne font pas de l'entreprise une entreprise « déjà connue ». Ignoré si `fenetre` est donnée (E9b
   * inchangé). Absent : comportement inchangé.
   */
  receptionAppel?: { recueAt: Date },
  /**
   * Affichage console seulement : ajoute l'indication « déjà cliente » (client actif sans facture récente). ÉTEINT
   * par défaut, car les décisions (`entrepriseLibre`, contact automatique) testent `signalements.length > 0` :
   * cette indication ne doit changer aucune décision.
   */
  // `sansApporteur` : l'appelant n'a pas à connaître l'occupant ; son nom n'est ni lu ni déchiffré.
  options: { avecDejaCliente?: boolean; sansApporteur?: boolean } = {},
): Promise<Signalement[]> {
  const out: Signalement[] = [];
  const enGrace = await lireIdsEnGrace(maintenant);
  const [presentations, tousClients] = await Promise.all([
    prisma.presentationEntreprise.findMany({
      where: {
        siren,
        // E1 : une réservation terminée sans validation occupe encore 30 jours.
        OR: [
          { statut: { in: ["reservee", "confirmee"] } },
          { statut: "terminee", id: { in: enGrace } },
        ],
        ...(saufId ? { id: { not: saufId } } : {}),
      },
      select: {
        id: true,
        statut: true,
        recueAt: true,
        protegeeJusquAt: true,
        ...(options.sansApporteur ? {} : { apporteur: { select: { prenom: true, nom: true } } }),
      },
    }),
    prisma.client.findMany({ where: { siren }, select: { id: true, siret: true, statut: true } }),
  ]);
  const etabs = await lireEtablissements(presentations.map((p) => p.id));
  // Art. 3.3 (2.6) : l'antériorité se juge par établissement. Une fiche client SANS SIRET compte
  // (on ne sait pas quel établissement elle désigne) : l'indication reste prudente.
  const clients =
    etablissement.siret && !etablissement.entreprise
      ? tousClients.filter((c) => !c.siret || c.siret.replace(/\s+/g, "") === etablissement.siret)
      : tousClients;
  const lignesGrace = await lireReservations(
    presentations.filter((p) => p.statut === "terminee").map((p) => p.id),
  );
  for (const p of presentations) {
    const enFenetre = p.statut === "terminee";
    if (
      !presentationOccupe(
        p,
        maintenant,
        enFenetre ? versReservationProvisoire(p.recueAt, lignesGrace.get(p.id)) : undefined,
      )
    )
      continue;
    if (!memePerimetre(etablissement, etabs.get(p.id)!)) continue;
    out.push({
      type: "deja_presentee",
      apporteur: p.apporteur ? nomComplet(p.apporteur.prenom, p.apporteur.nom) : "",
      statut: enFenetre ? "reservee" : (p.statut as "reservee" | "confirmee"),
      jusquAu: p.protegeeJusquAt,
    });
  }
  const clientId = { in: clients.map((c) => c.id) };
  if (clients.length === 0) return out;
  const ouverteAt = fenetre?.ouverteAt;
  const recueAt =
    !ouverteAt && receptionAppel && Number.isFinite(receptionAppel.recueAt.getTime())
      ? receptionAppel.recueAt
      : undefined;
  // Une seule date de coupure : la transmission (E9b) ou, à défaut, la réception de la demande `appel_v4`.
  const coupure = ouverteAt ?? recueAt;
  const [factures, devisRecents, facturesPosterieures, devisPosterieurs, devisSignes] =
    await Promise.all([
      prisma.factureFormation.count({
        where: {
          clientId,
          avoirDeId: null,
          statut: { in: [...STATUTS_FACTURE_EMISE] },
          emiseAt: { gte: ajouterMois(maintenant, -24) },
        },
      }),
      prisma.devis.count({
        where: {
          clientId,
          statut: { not: "brouillon" },
          OR: [
            { sentAt: { gte: ajouterMois(maintenant, -6) } },
            { sentAt: null, createdAt: { gte: ajouterMois(maintenant, -6) } },
          ],
        },
      }),
      coupure
        ? prisma.factureFormation.count({
            where: {
              clientId,
              avoirDeId: null,
              statut: { in: [...STATUTS_FACTURE_EMISE] },
              emiseAt: { gt: coupure },
            },
          })
        : Promise.resolve(0),
      coupure
        ? prisma.devis.count({
            where: {
              clientId,
              statut: { not: "brouillon" },
              OR: [{ sentAt: { gt: coupure } }, { sentAt: null, createdAt: { gt: coupure } }],
            },
          })
        : Promise.resolve(0),
      prisma.devis.findMany({
        where: { clientId, acceptedAt: { not: null } },
        select: {
          acceptedAt: true,
          montantTotalHtCents: true,
          facturesFormation: {
            where: { avoirDeId: null, statut: { notIn: ["brouillon", "annulee"] } },
            select: {
              statut: true,
              montantHtCents: true,
              avoirs: { select: { statut: true, montantHtCents: true, gesteCommercial: true } },
              payments: { select: { status: true } },
            },
          },
        },
      }),
    ]);
  // E9b : les émis après la transmission restent AFFICHÉS, mais à part et marqués inopposables.
  const facturesAvant = Math.max(0, factures - facturesPosterieures);
  const devisAvant = Math.max(0, devisRecents - devisPosterieurs);
  if (facturesAvant > 0) out.push({ type: "facture_recente", nombre: facturesAvant });
  if (devisAvant > 0) out.push({ type: "devis_recent", nombre: devisAvant });
  if (ouverteAt && facturesPosterieures > 0)
    out.push({ type: "facture_recente", nombre: facturesPosterieures, posterieureA: ouverteAt });
  if (ouverteAt && devisPosterieurs > 0)
    out.push({ type: "devis_recent", nombre: devisPosterieurs, posterieurA: ouverteAt });
  if (recueAt && facturesPosterieures > 0)
    out.push({ type: "facture_recente", nombre: facturesPosterieures, demandeRecueLe: recueAt });
  if (recueAt && devisPosterieurs > 0)
    out.push({ type: "devis_recent", nombre: devisPosterieurs, demandeRecueLe: recueAt });
  const nonFactures = devisSignes.filter((d) =>
    devisSigneNonFacture({
      montantTotalHtCents: d.montantTotalHtCents,
      // Même règle que la console des devis : ce qu'un avoir annule sans encaissement reste à facturer.
      facturesHtCents: d.facturesFormation
        .filter((f) => !factureEteinteSansPaiement(f))
        .map(htCompteSurDevisCents),
    }),
  );
  // Une commande signée APRÈS la coupure (transmission de la page ou réception de la demande) est rendue à part.
  // Date de signature illisible : comptée avant (échec prudent).
  const signeeApres = (d: { acceptedAt: Date | null }) =>
    !!coupure &&
    d.acceptedAt instanceof Date &&
    Number.isFinite(d.acceptedAt.getTime()) &&
    d.acceptedAt.getTime() > coupure.getTime();
  // Entièrement facturé au brut : seul un avoir le rend « non facturé ».
  const parAvoir = (d: (typeof nonFactures)[number]) =>
    !devisSigneNonFacture({
      montantTotalHtCents: d.montantTotalHtCents,
      facturesHtCents: d.facturesFormation.map((f) => f.montantHtCents),
    });
  const avant = nonFactures.filter((d) => !signeeApres(d));
  const signesApres = nonFactures.length - avant.length;
  const annules = avant.filter(parAvoir).length;
  const signesAvant = avant.length - annules;
  if (signesAvant > 0) out.push({ type: "devis_signe_non_facture", nombre: signesAvant });
  if (annules > 0)
    out.push({ type: "devis_signe_non_facture", nombre: annules, soldeAnnule: true });
  if (ouverteAt && signesApres > 0)
    out.push({ type: "devis_signe_non_facture", nombre: signesApres, posterieurA: ouverteAt });
  if (recueAt && signesApres > 0)
    out.push({ type: "devis_signe_non_facture", nombre: signesApres, demandeRecueLe: recueAt });
  // Recette lot 2, D2 : un client actif sans facture récente est signalé à part (une facture récente porte déjà
  // « Déjà cliente »). Rien n'est dit à l'apporteur ni à l'entreprise : ce signalement ne vit qu'en console.
  if (
    options.avecDejaCliente === true &&
    clients.some((c) => c.statut === "client_actif") &&
    !out.some((x) => x.type === "facture_recente")
  )
    out.push({ type: "deja_cliente" });
  return out;
}
