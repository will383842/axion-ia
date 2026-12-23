/**
 * Lecture du bloc « Corrections d'indexation proposées » (onglet Équipe › À valider) : lecture SEULE.
 * `null` = illisible (table absente ou panne) : jamais « aucune » à la place d'un « je ne sais pas ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { ACTIONS, type ActionProposee } from "./consignes";
import { DETECTEUR_MOTIFS } from "./tache";
import {
  CLE_PLAN_RETRAITS,
  correctionsAutoActives,
  lireRetraits,
  type RetraitPlan,
} from "@/lib/seo/plan-retraits";

export interface CorrectionLue {
  readonly id: string;
  readonly action: ActionProposee;
  readonly motif: string;
  readonly famille: string;
  readonly chemin: string;
  readonly preuves: ReadonlyArray<string>;
  readonly cibleProposee: string | null;
  readonly sources: ReadonlyArray<string>;
  readonly decision: boolean;
  readonly priorite: number;
}
export interface VueCorrections {
  readonly ouvertes: ReadonlyArray<CorrectionLue>;
  /** Adresses dont le motif a disparu depuis une proposition validée : à valider dans la Search Console (lecture seule). */
  readonly aRevalider: ReadonlyArray<string>;
}

const LIMITE = 100;
const REVALIDER_MAX = 20;

const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const liste = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

function lire(id: string, priorite: number, d: unknown): CorrectionLue | null {
  if (typeof d !== "object" || d === null || Array.isArray(d)) return null;
  const o = d as Record<string, unknown>;
  const action = (ACTIONS as ReadonlyArray<string>).includes(texte(o["action"]))
    ? (o["action"] as ActionProposee)
    : null;
  if (!action) return null;
  return {
    id,
    action,
    motif: texte(o["motif"]),
    famille: texte(o["famille"]),
    chemin: texte(o["chemin"]),
    preuves: liste(o["preuves"]),
    cibleProposee: texte(o["cibleProposee"]) || null,
    sources: liste(o["sources"]),
    decision: o["decision"] === true,
    priorite,
  };
}

export async function lireCorrections(
  prisma: Pick<PrismaClient, "seoOpportunite" | "seoUrlConnue"> &
    Partial<Pick<PrismaClient, "contentGenConfig">>,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<VueCorrections | null> {
  try {
    const derniere = await prisma.seoOpportunite.findFirst({
      where: { detecteur: DETECTEUR_MOTIFS },
      orderBy: { semaine: "desc" },
      select: { semaine: true },
    });
    const ouvertes: CorrectionLue[] = [];
    if (derniere) {
      const l = await prisma.seoOpportunite.findMany({
        where: { detecteur: DETECTEUR_MOTIFS, etat: "ouverte", semaine: derniere.semaine },
        orderBy: { priorite: "desc" },
        take: LIMITE,
        select: { id: true, priorite: true, details: true },
      });
      for (const x of l) {
        const c = lire(x.id, x.priorite, x.details);
        if (c) ouvertes.push(c);
      }
    }
    // K10-auto : une adresse retirée reste à l'écran après sa semaine, sinon « Écarter » disparaît.
    if (correctionsAutoActives(env) && prisma.contentGenConfig) {
      ouvertes.unshift(...(await lireRetirees(prisma, ouvertes)));
    }
    const validees = await prisma.seoOpportunite.findMany({
      where: { detecteur: DETECTEUR_MOTIFS, etat: "traitee" },
      orderBy: { misAJourLe: "desc" },
      take: LIMITE,
      select: { details: true },
    });
    const chemins = [
      ...new Set(
        validees
          .map((v) => texte((v.details as Record<string, unknown> | null)?.["chemin"]))
          .filter((c) => c.startsWith("/")),
      ),
    ];
    let aRevalider: string[] = [];
    if (chemins.length > 0) {
      const ok = await prisma.seoUrlConnue.findMany({
        where: { chemin: { in: chemins }, dernierCode: "indexe" },
        orderBy: { chemin: "asc" },
        take: REVALIDER_MAX,
        select: { chemin: true },
      });
      aRevalider = ok.map((x) => x.chemin);
    }
    return { ouvertes, aRevalider };
  } catch {
    return null;
  }
}

async function lireRetirees(
  prisma: Parameters<typeof lireCorrections>[0],
  dejaVues: CorrectionLue[],
): Promise<CorrectionLue[]> {
  const config = await prisma.contentGenConfig?.findUnique({ where: { key: CLE_PLAN_RETRAITS } });
  const retraits = new Map<string, RetraitPlan>(
    lireRetraits(config?.value).map((r) => [r.chemin, r]),
  );
  if (retraits.size === 0) return [];
  const lignes = await prisma.seoOpportunite.findMany({
    where: {
      detecteur: DETECTEUR_MOTIFS,
      etat: "ouverte",
      cible: { in: [...retraits.values()].map((r) => r.cible) },
    },
    orderBy: { semaine: "desc" },
    select: { id: true, priorite: true, details: true },
  });
  const sortie = new Map<string, CorrectionLue>();
  for (const x of lignes) {
    const c = lire(x.id, x.priorite, x.details);
    const r = c ? retraits.get(c.chemin) : undefined;
    if (!c || !r || sortie.has(c.chemin)) continue;
    const note = `Retirée du plan le ${String(r.le).slice(0, 10)} : « Écarter » la remet.`;
    sortie.set(c.chemin, { ...c, preuves: [...c.preuves, note] });
  }
  // La version annotée remplace celle de la dernière semaine.
  for (let i = dejaVues.length - 1; i >= 0; i -= 1) {
    const v = dejaVues[i]!;
    if (v.action === "retirer_du_plan" && sortie.has(v.chemin)) dejaVues.splice(i, 1);
  }
  return [...sortie.values()];
}
