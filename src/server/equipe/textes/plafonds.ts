// Plafonds de dépense de l'amélioration automatique des textes (RED-2).
//
// Module NEUTRE : ni `server-only`, ni `next/*`, rien sous le dossier du générateur de contenu.
// Lu par l'app (console) ET par le worker (tâche d'amélioration).
// Deux plafonds tenus à part du plafond mensuel du blog : par page et par mois, et global par mois.
// Aucune alerte Telegram : « plafond atteint » se lit en console.

import { prisma } from "@/lib/prisma";

export const CLE_PLAFONDS = "equipe.redaction_auto.plafonds";
export const PLAFOND_PAGE_MOIS_DEFAUT_USD = 5;
export const PLAFOND_MOIS_DEFAUT_USD = 450;
export const BORNE_PAGE_MOIS_USD = 10;
export const BORNE_MOIS_USD = 1000;
/** Lues par RED-3 (« Redemander » dans « Ma page ») ; déclarées ici seulement. */
export const REDEMANDES_MA_PAGE_PAR_MOIS = 3;
export const ATTENTE_ENTRE_DEMANDES_MIN = 10;

type Db = Pick<typeof prisma, "siteSetting" | "teamPageAmelioration">;

export interface Plafonds {
  pageMoisUsd: number;
  moisUsd: number;
}

// ── Mois de Paris (calcul recopié du registre de coûts du blog, sans l'importer) ──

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

function champsParis(instant: Date): { year: number; month: number; offsetMs: number } {
  const p: Record<string, number> = {};
  for (const part of FORMAT_PARIS.formatToParts(instant)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  const offsetMs = asUtc - Math.floor(instant.getTime() / 1000) * 1000;
  return { year: p.year!, month: p.month!, offsetMs };
}

/** Minuit du 1er du mois courant, heure de Paris. */
export function debutDuMoisParis(maintenant: Date = new Date()): Date {
  const { year, month } = champsParis(maintenant);
  // Les changements d'heure ont lieu la nuit, jamais à 00:00 : deux passes suffisent.
  let guess = Date.UTC(year, month - 1, 1);
  for (let i = 0; i < 2; i++) {
    guess = Date.UTC(year, month - 1, 1) - champsParis(new Date(guess)).offsetMs;
  }
  return new Date(guess);
}

// ── Lecture et écriture des plafonds ──

function valeurValide(v: unknown, defaut: number, borne: number): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return defaut;
  return Math.min(v, borne);
}

export async function lirePlafonds(db: Pick<Db, "siteSetting"> = prisma): Promise<Plafonds> {
  let brut: unknown = null;
  try {
    const ligne = await db.siteSetting.findUnique({ where: { key: CLE_PLAFONDS } });
    brut = ligne?.value ?? null;
  } catch {
    brut = null;
  }
  const v = brut && typeof brut === "object" ? (brut as Record<string, unknown>) : {};
  return {
    pageMoisUsd: valeurValide(v.pageMoisUsd, PLAFOND_PAGE_MOIS_DEFAUT_USD, BORNE_PAGE_MOIS_USD),
    moisUsd: valeurValide(v.moisUsd, PLAFOND_MOIS_DEFAUT_USD, BORNE_MOIS_USD),
  };
}

export async function ecrirePlafonds(
  pageMoisUsd: number,
  moisUsd: number,
  adminId: string,
  db: Pick<Db, "siteSetting"> = prisma,
): Promise<void> {
  const ok = (v: number, borne: number) => Number.isFinite(v) && v > 0 && v <= borne;
  if (!ok(pageMoisUsd, BORNE_PAGE_MOIS_USD) || !ok(moisUsd, BORNE_MOIS_USD)) {
    throw new Error("Plafonds hors bornes");
  }
  const valeur = {
    pageMoisUsd: Math.round(pageMoisUsd * 100) / 100,
    moisUsd: Math.round(moisUsd * 100) / 100,
  };
  await db.siteSetting.upsert({
    where: { key: CLE_PLAFONDS },
    create: {
      key: CLE_PLAFONDS,
      value: valeur,
      description:
        "Chantier pages des collaborateurs — plafonds de dépense de l'amélioration des textes",
      category: "general",
      updatedByAdminId: adminId,
    },
    update: { value: valeur, updatedByAdminId: adminId },
  });
}

// ── Coûts ──

/** Dépense du mois (Paris) ; `memberId` nul = toutes les pages. */
export async function coutDuMois(
  memberId: string | null,
  maintenant: Date = new Date(),
  db: Pick<Db, "teamPageAmelioration"> = prisma,
): Promise<number> {
  const r = await db.teamPageAmelioration.aggregate({
    where: {
      ...(memberId ? { memberId } : {}),
      creeLe: { gte: debutDuMoisParis(maintenant) },
    },
    _sum: { coutUsd: true },
  });
  return Number(r._sum.coutUsd ?? 0);
}

/** À appeler AVANT chaque appel au modèle, avec le coût maximal possible de cet appel. */
export async function verifierPlafonds(
  memberId: string,
  coutMaxUsd: number,
  maintenant: Date = new Date(),
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; motif: "plafond_page" | "plafond_mois" }> {
  const plafonds = await lirePlafonds(db);
  if ((await coutDuMois(memberId, maintenant, db)) + coutMaxUsd > plafonds.pageMoisUsd) {
    return { ok: false, motif: "plafond_page" };
  }
  if ((await coutDuMois(null, maintenant, db)) + coutMaxUsd > plafonds.moisUsd) {
    return { ok: false, motif: "plafond_mois" };
  }
  return { ok: true };
}

/**
 * Plafond GLOBAL du mois seulement : sert au contrôle propre du chef (`garderCoutReel`), qui tient en plus son
 * anti-boucle `COUT_PAGE_MAX_USD` (5 $). Attention : les étapes que le chef lance (rédaction, examen, reprise) passent,
 * elles, par `verifierPlafonds`, donc par le plafond par page et par mois (`pageMoisUsd`, 5 $ par défaut, borne 10 $).
 * Deux niveaux s'appliquent : le plus bas des deux arrête la page.
 */
export async function verifierPlafondMois(
  coutMaxUsd: number,
  maintenant: Date = new Date(),
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; motif: "plafond_mois" }> {
  const plafonds = await lirePlafonds(db);
  if ((await coutDuMois(null, maintenant, db)) + coutMaxUsd > plafonds.moisUsd) {
    return { ok: false, motif: "plafond_mois" };
  }
  return { ok: true };
}

export interface CoutEnregistre {
  memberId: string;
  ameliorationId: string;
  model: string;
  jetonsEntree: number;
  jetonsSortie: number;
  coutUsd: number;
}

/**
 * À appeler APRÈS chaque appel au modèle : incrémente la tâche et écrit une ligne du registre de
 * coûts (sans tâche du blog, sans compteur de fournisseur : compteur propre au chantier).
 */
export async function enregistrerCout(
  c: CoutEnregistre,
  db: Pick<typeof prisma, "teamPageAmelioration" | "costLedger" | "$transaction"> = prisma,
): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.teamPageAmelioration.update({
      where: { id: c.ameliorationId },
      data: {
        coutUsd: { increment: c.coutUsd },
        jetonsEntree: { increment: c.jetonsEntree },
        jetonsSortie: { increment: c.jetonsSortie },
      },
    });
    await tx.costLedger.create({
      data: {
        provider: "anthropic",
        model: c.model,
        tokensInput: c.jetonsEntree,
        tokensOutput: c.jetonsSortie,
        costUsd: c.coutUsd,
        role: "equipe_page",
      },
    });
  });
}
