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
  | { type: "facture_recente"; nombre: number; posterieureA?: Date }
  | { type: "devis_recent"; nombre: number; posterieurA?: Date }
  | { type: "devis_signe_non_facture"; nombre: number };

/** Un devis signé est-il entièrement facturé ? (factures hors avoirs, brouillons et annulées) */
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
  fenetre?: {
    ouverteAt: Date;
    /** Contrôle daté de la réception : un devis signé APRÈS `ouverteAt` ne compte pas. */
    devisSignesAvantSeulement?: boolean;
  },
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
        apporteur: { select: { prenom: true, nom: true } },
      },
    }),
    prisma.client.findMany({ where: { siren }, select: { id: true, siret: true } }),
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
      apporteur: nomComplet(p.apporteur.prenom, p.apporteur.nom),
      statut: enFenetre ? "reservee" : (p.statut as "reservee" | "confirmee"),
      jusquAu: p.protegeeJusquAt,
    });
  }
  const clientId = { in: clients.map((c) => c.id) };
  if (clients.length === 0) return out;
  const ouverteAt = fenetre?.ouverteAt;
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
      ouverteAt
        ? prisma.factureFormation.count({
            where: {
              clientId,
              avoirDeId: null,
              statut: { in: [...STATUTS_FACTURE_EMISE] },
              emiseAt: { gt: ouverteAt },
            },
          })
        : Promise.resolve(0),
      ouverteAt
        ? prisma.devis.count({
            where: {
              clientId,
              statut: { not: "brouillon" },
              OR: [{ sentAt: { gt: ouverteAt } }, { sentAt: null, createdAt: { gt: ouverteAt } }],
            },
          })
        : Promise.resolve(0),
      prisma.devis.findMany({
        where: {
          clientId,
          acceptedAt: {
            not: null,
            ...(ouverteAt && fenetre?.devisSignesAvantSeulement ? { lte: ouverteAt } : {}),
          },
        },
        select: {
          montantTotalHtCents: true,
          facturesFormation: {
            where: { avoirDeId: null, statut: { notIn: ["brouillon", "annulee"] } },
            select: { montantHtCents: true },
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
  const nonFactures = devisSignes.filter((d) =>
    devisSigneNonFacture({
      montantTotalHtCents: d.montantTotalHtCents,
      facturesHtCents: d.facturesFormation.map((f) => f.montantHtCents),
    }),
  ).length;
  if (nonFactures > 0) out.push({ type: "devis_signe_non_facture", nombre: nonFactures });
  return out;
}
