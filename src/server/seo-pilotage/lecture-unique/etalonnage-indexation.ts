/**
 * Étalonnage de la « part indexée » (fiche P-mesure-6). Module sans écran.
 *
 * La part indexée du relevé hebdomadaire (`partIndexee`) mesure un ÉCHANTILLON : les pages que
 * l'inspection a contrôlées, pas tout le site. On l'affiche donc avec sa taille et un intervalle de
 * Wilson à 95 %. Si un import d'export « Pages » de la Search Console de moins de 35 jours existe,
 * sa valeur passe en premier ; au-delà de `ECART_ETALONNAGE_POINTS` points d'écart avec
 * l'échantillon, une alerte « étalonnage » est posée. Sans import, rien ne change.
 *
 * Règle d'or : source illisible ou vide = `null`, jamais 0. Aucune adresse, aucune donnée personnelle.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_TENDANCES_INDEXATION } from "../ecran/tendances-indexation";

/** Un export « Pages » plus vieux que cela ne représente plus le site. */
export const FRAICHEUR_IMPORT_PAGES_JOURS = 35;
/** Écart (en points de pourcentage) au-delà duquel l'échantillon est jugé mal étalonné. */
export const ECART_ETALONNAGE_POINTS = 10;
const MS_JOUR = 86_400_000;

/**
 * % de pages INDEXABLES (tout sauf les exclusions voulues : noindex, doublon, canonique ailleurs)
 * qui sont indexées, d'après les motifs d'exclusion d'un relevé.
 */
export function partIndexee(motifs: unknown): number | null {
  const e = effectifsIndexation(motifs);
  return e === null ? null : (e.indexees / e.indexables) * 100;
}

export function effectifsIndexation(
  motifs: unknown,
): { readonly indexees: number; readonly indexables: number } | null {
  if (typeof motifs !== "object" || motifs === null) return null;
  const m = motifs as Record<string, unknown>;
  const n = (k: string): number => (typeof m[k] === "number" ? (m[k] as number) : 0);
  const total = Object.values(m).reduce<number>((s, v) => s + (typeof v === "number" ? v : 0), 0);
  const indexables = total - n("exclu");
  return indexables > 0 ? { indexees: n("indexe"), indexables } : null;
}

export interface IntervalleWilson {
  /** Bornes en %, arrondies à l'unité près par l'appelant. */
  readonly bas: number;
  readonly haut: number;
}

/** Intervalle de Wilson à 95 % pour `k` succès sur `n` (en %). `null` si `n` n'est pas > 0. */
export function intervalleWilson(k: number, n: number): IntervalleWilson | null {
  if (!Number.isFinite(k) || !Number.isFinite(n) || n <= 0 || k < 0 || k > n) return null;
  const z = 1.96;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const demi = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { bas: Math.max(0, (centre - demi) * 100), haut: Math.min(100, (centre + demi) * 100) };
}

export interface EchantillonIndexation {
  readonly part: number;
  readonly taille: number;
  readonly bas: number;
  readonly haut: number;
  /** Jour du relevé (AAAA-MM-JJ). */
  readonly jour: string;
}

export interface ImportPages {
  readonly part: number;
  /** Jour de l'export (AAAA-MM-JJ). */
  readonly jour: string;
}

export interface EtalonnageIndexation {
  readonly echantillon: EchantillonIndexation;
  readonly importPages: ImportPages;
  /** Écart absolu, en points de pourcentage. */
  readonly ecartPoints: number;
}

export function libelleEchantillon(e: EchantillonIndexation): string {
  const r = (x: number): number => Math.round(x);
  return `échantillon de ${e.taille.toLocaleString("fr-FR")} pages : ${r(e.part)} % (entre ${r(e.bas)} et ${r(e.haut)} %)`;
}

/** Texte « valeur de l'import en premier, puis l'échantillon » ; sans import, l'échantillon seul. */
export function libelleIndexation(e: EchantillonIndexation, i: ImportPages | null): string {
  const lib = libelleEchantillon(e);
  return i === null ? lib : `Export Pages du ${i.jour} : ${Math.round(i.part)} % · ${lib}`;
}

/** Une alerte seulement si l'écart dépasse STRICTEMENT le seuil. */
export function etalonner(
  echantillon: EchantillonIndexation | null,
  importPages: ImportPages | null,
): EtalonnageIndexation | null {
  if (echantillon === null || importPages === null) return null;
  const ecartPoints = Math.abs(echantillon.part - importPages.part);
  return ecartPoints > ECART_ETALONNAGE_POINTS ? { echantillon, importPages, ecartPoints } : null;
}

type LecteurEtalonnage = Partial<Pick<PrismaClient, "seoMotifJour" | "contentGenConfig">>;

/** Dernier export « Pages » (source csv, séries `indexe` / `non_indexe`) de moins de 35 jours. */
export async function lireImportPages(
  db: LecteurEtalonnage,
  maintenant: Date,
): Promise<ImportPages | null> {
  try {
    if (!db.seoMotifJour) return null;
    const depuis = new Date(maintenant.getTime() - FRAICHEUR_IMPORT_PAGES_JOURS * MS_JOUR);
    const lignes = await db.seoMotifJour.findMany({
      where: {
        source: "csv",
        motif: { in: ["indexe", "non_indexe"] },
        date: { gte: depuis, lte: maintenant },
      },
      select: { date: true, motif: true, nombre: true },
      orderBy: { date: "desc" },
      take: 200,
    });
    const parJour = new Map<string, { indexe?: number; non_indexe?: number }>();
    for (const l of lignes) {
      const j = l.date.toISOString().slice(0, 10);
      const v = parJour.get(j) ?? {};
      if (l.motif === "indexe") v.indexe = l.nombre;
      else v.non_indexe = l.nombre;
      parJour.set(j, v);
    }
    for (const j of [...parJour.keys()].sort().reverse()) {
      const v = parJour.get(j)!;
      if (v.indexe === undefined || v.non_indexe === undefined) continue;
      const total = v.indexe + v.non_indexe;
      if (total > 0) return { part: (v.indexe / total) * 100, jour: j };
    }
    return null;
  } catch {
    return null;
  }
}

/** Dernier relevé hebdomadaire des motifs, avec la taille de l'échantillon. */
export function echantillonDepuisPoints(points: unknown): EchantillonIndexation | null {
  if (!Array.isArray(points)) return null;
  let meilleur: { jour: string; motifs: unknown } | null = null;
  for (const p of points as Array<{ jour?: unknown; motifs?: unknown }>) {
    if (typeof p?.jour !== "string" || Number.isNaN(Date.parse(p.jour))) continue;
    if (effectifsIndexation(p.motifs) === null) continue;
    if (meilleur === null || p.jour > meilleur.jour) meilleur = { jour: p.jour, motifs: p.motifs };
  }
  if (meilleur === null) return null;
  const e = effectifsIndexation(meilleur.motifs)!;
  const w = intervalleWilson(e.indexees, e.indexables);
  if (w === null) return null;
  return {
    part: (e.indexees / e.indexables) * 100,
    taille: e.indexables,
    bas: w.bas,
    haut: w.haut,
    jour: meilleur.jour,
  };
}

/** Lecture complète pour l'écran « Aujourd'hui » : `null` si l'une des deux sources manque. */
export async function lireEtalonnage(
  db: LecteurEtalonnage,
  maintenant: Date,
): Promise<EtalonnageIndexation | null> {
  try {
    if (!db.contentGenConfig) return null;
    const ligne = await db.contentGenConfig.findUnique({
      where: { key: CLE_TENDANCES_INDEXATION },
    });
    const echantillon = echantillonDepuisPoints(
      (ligne?.value as { points?: unknown } | null)?.points,
    );
    return etalonner(echantillon, await lireImportPages(db, maintenant));
  } catch {
    return null;
  }
}
