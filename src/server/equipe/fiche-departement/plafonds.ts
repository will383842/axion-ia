// Fiche locale par département (LOCAL-1, 1.6) : plafonds de dépense et réservation du coût.
//
// Modèle : `src/server/equipe/textes/plafonds.ts` (réglage en `SiteSetting`, écriture directe dans `CostLedger`).
// Inutilisable ici : `reserverCout` / `assertPlafondsClaude`, qui exigent un `content_gen_jobs`.
//
// RÈGLE DE SÛRETÉ : réglage absent, mal formé ou non positif = plafond 0 = AUCUNE recherche. Le dépôt ne
// contient donc aucun montant : ils se posent hors dépôt, dans `SiteSetting`.
//
// Pas de `server-only`, pas de `next/*` : lu par le worker.

import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, lireValeur } from "../interrupteurs";
import { computeClaudeCost } from "@/server/clients/claude-search";
import { PRIX_RECHERCHE_USD } from "@/server/content-gen/clients/claude-search";

export const CLE_PLAFONDS_FICHES = "equipe.fiches_departement_plafonds";
export const ROLE_COUT_FICHE = "fiche_departement";

export interface PlafondsFiches {
  jourUsd: number;
  moisUsd: number;
  parAppelUsd: number;
}

/** Aucun appel permis. */
export const PLAFONDS_NULS: PlafondsFiches = { jourUsd: 0, moisUsd: 0, parAppelUsd: 0 };

export function jobIdFiche(code: string): string {
  return `fiche-departement:${code}`;
}

type DbLecture = Pick<typeof prisma, "siteSetting">;

function positif(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Lit la valeur brute. Toute forme inattendue = 0 sur CHAQUE champ ; un champ à 0 interdit tout appel. */
export function plafondsDepuisValeur(valeur: unknown): PlafondsFiches {
  if (valeur === null || typeof valeur !== "object" || Array.isArray(valeur)) return PLAFONDS_NULS;
  const v = valeur as Record<string, unknown>;
  const p = {
    jourUsd: positif(v.jourUsd),
    moisUsd: positif(v.moisUsd),
    parAppelUsd: positif(v.parAppelUsd),
  };
  // Un seul champ manquant suffit à tout interdire : pas de plafond partiel.
  return p.jourUsd > 0 && p.moisUsd > 0 && p.parAppelUsd > 0 ? p : PLAFONDS_NULS;
}

export async function lirePlafondsFiches(db: DbLecture = prisma): Promise<PlafondsFiches> {
  try {
    const l = await db.siteSetting.findUnique({ where: { key: CLE_PLAFONDS_FICHES } });
    return plafondsDepuisValeur(l?.value);
  } catch {
    return PLAFONDS_NULS;
  }
}

// ── Jour et mois de Paris ─────────────────────────────────────────────────────

const FORMAT_PARIS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function champsParis(instant: Date): {
  year: number;
  month: number;
  day: number;
  offsetMs: number;
} {
  const p: Record<string, number> = {};
  for (const part of FORMAT_PARIS.formatToParts(instant)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  const offsetMs = asUtc - Math.floor(instant.getTime() / 1000) * 1000;
  return { year: p.year!, month: p.month!, day: p.day!, offsetMs };
}

function minuitParis(instant: Date, jour: boolean): Date {
  const { year, month, day } = champsParis(instant);
  const cible = Date.UTC(year, month - 1, jour ? day : 1);
  // Les changements d'heure ont lieu la nuit, jamais à 00:00 : deux passes suffisent.
  let guess = cible;
  for (let i = 0; i < 2; i++) guess = cible - champsParis(new Date(guess)).offsetMs;
  return new Date(guess);
}

export const debutDuJourParis = (m: Date = new Date()): Date => minuitParis(m, true);
export const debutDuMoisFiches = (m: Date = new Date()): Date => minuitParis(m, false);

// ── Réservation ───────────────────────────────────────────────────────────────

export type MotifRefus = "interrupteur_eteint" | "plafond_absent" | "plafond_jour" | "plafond_mois";

export type Reservation =
  { ok: true; id: string; reserveUsd: number } | { ok: false; motif: MotifRefus };

type TxFiches = Pick<typeof prisma, "siteSetting" | "costLedger" | "$executeRaw">;
export type DbReservation = { $transaction: <T>(fn: (tx: TxFiches) => Promise<T>) => Promise<T> };

async function sommeDepuis(tx: TxFiches, depuis: Date): Promise<number> {
  const r = await tx.costLedger.aggregate({
    where: { role: ROLE_COUT_FICHE, timestamp: { gte: depuis } },
    _sum: { costUsd: true },
  });
  return Number(r._sum.costUsd ?? 0);
}

async function interrupteurAllume(tx: TxFiches): Promise<boolean> {
  try {
    const l = await tx.siteSetting.findUnique({ where: { key: CLES_EQUIPE.fichesDepartement } });
    return lireValeur(l?.value).actif;
  } catch {
    return false;
  }
}

/**
 * Réserve le coût MAXIMAL d'un appel : une ligne `CostLedger` au coût `parAppelUsd`, sous verrou consultatif
 * (deux réservations simultanées ne dépassent donc jamais le plafond). À appeler AVANT tout appel facturable.
 */
export async function reserverCoutFiche(
  code: string,
  maintenant: Date = new Date(),
  db: DbReservation = prisma as unknown as DbReservation,
): Promise<Reservation> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fiche_departement_cap'))`;
    // L'interrupteur est relu ICI, sous le verrou et sans cache : éteint entre le choix de la fiche et la
    // réservation (ou lecture en échec) = refus, aucune ligne écrite.
    if (!(await interrupteurAllume(tx)))
      return { ok: false, motif: "interrupteur_eteint" } as const;
    const plafonds = await lirePlafondsFiches(tx);
    if (plafonds.parAppelUsd <= 0) return { ok: false, motif: "plafond_absent" } as const;
    if (
      (await sommeDepuis(tx, debutDuJourParis(maintenant))) + plafonds.parAppelUsd >
      plafonds.jourUsd
    ) {
      return { ok: false, motif: "plafond_jour" } as const;
    }
    if (
      (await sommeDepuis(tx, debutDuMoisFiches(maintenant))) + plafonds.parAppelUsd >
      plafonds.moisUsd
    ) {
      return { ok: false, motif: "plafond_mois" } as const;
    }
    const l = await tx.costLedger.create({
      data: {
        provider: "anthropic",
        model: "reservation",
        costUsd: plafonds.parAppelUsd,
        role: ROLE_COUT_FICHE,
        jobId: jobIdFiche(code),
        timestamp: maintenant,
      },
      select: { id: true },
    });
    return { ok: true, id: l.id, reserveUsd: plafonds.parAppelUsd } as const;
  });
}

export interface UsageReel {
  modele: string;
  jetonsEntree: number;
  jetonsSortie: number;
  recherches: number;
}

/** Coût réel : jetons + recherches payantes (les lectures de pages ne coûtent que des jetons). */
export function coutReelUsd(u: UsageReel): number {
  return (
    computeClaudeCost(u.modele, u.jetonsEntree, u.jetonsSortie) + u.recherches * PRIX_RECHERCHE_USD
  );
}

type DbMaj = Pick<typeof prisma, "costLedger">;

/** Remplace le coût réservé par le coût réel. Ne lève pas : une réservation non soldée reste au maximum. */
export async function solderCoutFiche(
  reservationId: string,
  usage: UsageReel,
  db: DbMaj = prisma,
): Promise<void> {
  try {
    await db.costLedger.update({
      where: { id: reservationId },
      data: {
        model: usage.modele,
        tokensInput: usage.jetonsEntree,
        tokensOutput: usage.jetonsSortie,
        costUsd: coutReelUsd(usage),
      },
    });
  } catch {
    // Reste au maximum réservé : on compte trop, jamais trop peu.
  }
}

/**
 * Coupure (délai, 5xx, erreur inconnue) : l'usage réel est inconnu, donc on écrit max(réservé, coût au moins)
 * (`coutAuMoinsUsd` de l'erreur d'appel) : jamais moins que le réservé, jamais moins que le coût déjà atteint
 * plus le pire coût du tour coupé. Ne lève pas : en cas d'échec la réservation reste au maximum.
 */
export async function solderCoupureFiche(
  reservationId: string,
  reserveUsd: number,
  coutAuMoinsUsd: number | undefined,
  db: DbMaj = prisma,
): Promise<void> {
  const montant = Math.max(
    reserveUsd,
    typeof coutAuMoinsUsd === "number" && Number.isFinite(coutAuMoinsUsd) ? coutAuMoinsUsd : 0,
  );
  try {
    await db.costLedger.update({ where: { id: reservationId }, data: { costUsd: montant } });
  } catch {
    // Reste au maximum réservé.
  }
}

/** Avant tout appel facturable (sonde en échec, clé absente) : la réservation passe à 0. */
export async function libererCoutFiche(reservationId: string, db: DbMaj = prisma): Promise<void> {
  try {
    await db.costLedger.update({ where: { id: reservationId }, data: { costUsd: 0 } });
  } catch {
    // Reste au maximum réservé.
  }
}
