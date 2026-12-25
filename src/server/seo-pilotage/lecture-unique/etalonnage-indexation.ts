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
import { LIGNES_ENRICHIES } from "../import-gsc/ameliorations";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { classerCouverture } from "../ecran/indexation";
import { CLE_TENDANCES_INDEXATION } from "../ecran/tendances-indexation";
import { PREFIXE_AUTRE, estCodeConnu, type CodeMotif } from "../motifs/codes";

/** Un export « Pages » plus vieux que cela ne représente plus le site. */
export const FRAICHEUR_IMPORT_PAGES_JOURS = 35;
/** Écart (en points de pourcentage) au-delà duquel l'échantillon est jugé mal étalonné. */
export const ECART_ETALONNAGE_POINTS = 10;
const MS_JOUR = 86_400_000;
/** Écart maximal (jours) entre le dernier point de série et l'instantané des motifs. */
export const FENETRE_MOTIFS_JOURS = 7;
/** La somme des motifs doit valoir `non_indexe` à ce rapport près (quelques %). */
export const TOLERANCE_SOMME_MOTIFS = 0.05;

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
  /**
   * `false` : les motifs d'exclusion de ce jour n'ont pas été importés, donc le dénominateur de
   * l'export garde les exclusions voulues et n'est pas comparable à celui de l'échantillon.
   * Absent = comparable.
   */
  readonly comparable?: boolean;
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
  if (i === null) return lib;
  const note = i.comparable === false ? " (exclusions voulues comprises, non comparable)" : "";
  return `Export Pages du ${i.jour} : ${Math.round(i.part)} %${note} · ${lib}`;
}

/** Écart maximal entre le jour de l'échantillon et celui de l'export pour les comparer. */
export const ECART_JOURS_MAX_ETALONNAGE = 14;
const enMs = (jour: string): number => Date.parse(`${jour}T00:00:00.000Z`);

/**
 * Une alerte seulement si l'écart dépasse STRICTEMENT le seuil. Avec `maintenant`, l'échantillon
 * doit aussi avoir la fraîcheur de l'import (≤ 35 jours, et à moins de 14 jours de lui) : un
 * échantillon plus ancien ne représente plus le site, on ne compare pas (aucune alerte).
 */
export function etalonner(
  echantillon: EchantillonIndexation | null,
  importPages: ImportPages | null,
  maintenant?: Date,
): EtalonnageIndexation | null {
  if (echantillon === null || importPages === null) return null;
  if (maintenant !== undefined) {
    const jE = enMs(echantillon.jour);
    const jI = enMs(importPages.jour);
    if (!Number.isFinite(jE) || !Number.isFinite(jI)) return null;
    if (maintenant.getTime() - jE > FRAICHEUR_IMPORT_PAGES_JOURS * MS_JOUR) return null;
    if (Math.abs(jE - jI) > ECART_JOURS_MAX_ETALONNAGE * MS_JOUR) return null;
  }
  // Dénominateurs différents : on affiche les deux valeurs, sans alerte.
  if (importPages.comparable === false) return null;
  const ecartPoints = Math.abs(echantillon.part - importPages.part);
  return ecartPoints > ECART_ETALONNAGE_POINTS ? { echantillon, importPages, ecartPoints } : null;
}

type LecteurEtalonnage = Partial<Pick<PrismaClient, "seoMotifJour" | "contentGenConfig">>;

/**
 * Texte « coverageState » (anglais de l'API) de chaque code d'import, pour le classer avec
 * `classerCouverture` : même classement que la valeur `exclu` de l'échantillon inspecté.
 */
const COUVERTURE_PAR_CODE: Readonly<Record<CodeMotif, string>> = {
  indexe: "Submitted and indexed",
  explore_non_indexe: "Crawled - currently not indexed",
  detecte_non_indexe: "Discovered - currently not indexed",
  noindex: "Excluded by 'noindex' tag",
  introuvable_404: "Not found (404)",
  soft_404: "Soft 404",
  redirection: "Page with redirect",
  robots_txt: "Blocked by robots.txt",
  canonique_ok: "Alternate page with proper canonical tag",
  doublon_sans_canonique: "Duplicate without user-selected canonical",
  doublon_canonique_google: "Duplicate, Google chose different canonical than user",
  erreur_5xx: "Server error (5xx)",
  erreur_4xx: "Blocked due to other 4xx issue",
  acces_interdit_403: "Blocked due to access forbidden (403)",
  non_autorisee_401: "Blocked due to unauthorized request (401)",
  inconnue_google: "URL is unknown to Google",
  indexe_bloque_robots: "Indexed, though blocked by robots.txt",
  erreur_redirection: "Redirect error",
  indexe_sans_contenu: "Indexed without content",
  bloque_outil_suppression: "Blocked by page removal tool",
};

/** Un motif d'import est-il une exclusion voulue (classé `exclu` comme dans l'échantillon) ? */
export function estExclusionVoulue(motif: string): boolean {
  const texte = estCodeConnu(motif)
    ? COUVERTURE_PAR_CODE[motif]
    : motif.startsWith(PREFIXE_AUTRE)
      ? motif.slice(PREFIXE_AUTRE.length)
      : motif;
  return classerCouverture(null, texte) === "exclu";
}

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
        date: { gte: depuis, lte: maintenant },
        NOT: LIGNES_ENRICHIES,
      },
      select: { date: true, motif: true, nombre: true },
      orderBy: { date: "desc" },
      take: 5000,
    });
    const parJour = new Map<
      string,
      { indexe?: number; non_indexe?: number; motifs: number; somme: number; exclus: number }
    >();
    for (const l of lignes) {
      const j = l.date.toISOString().slice(0, 10);
      const v = parJour.get(j) ?? { motifs: 0, somme: 0, exclus: 0 };
      if (l.motif === "indexe") v.indexe = l.nombre;
      else if (l.motif === "non_indexe") v.non_indexe = l.nombre;
      else {
        // Motifs d'exclusion du même import (une ligne par motif et par jour).
        v.motifs += 1;
        v.somme += l.nombre;
        if (estExclusionVoulue(l.motif)) v.exclus += l.nombre;
      }
      parJour.set(j, v);
    }
    const joursMotifs = [...parJour.keys()].filter((j) => parJour.get(j)!.motifs > 0).sort();
    // Jours porteurs des deux séries, du plus récent au plus ancien.
    const jours = [...parJour.keys()]
      .sort()
      .reverse()
      .filter((j) => {
        const v = parJour.get(j)!;
        return v.indexe !== undefined && v.non_indexe !== undefined && v.indexe + v.non_indexe > 0;
      });
    // Premier jour dont les motifs couvrent à peu près tout le « non indexé » : un export détail
    // partiel (un seul motif) sur un jour récent ne rend pas la série non comparable.
    for (const j of jours) {
      const v = parJour.get(j)!;
      const total = v.indexe! + v.non_indexe!;
      // Les motifs sont datés du jour de l'import, la série du graphique Google, en retard de
      // quelques jours : instantané des motifs le plus proche, à date égale ou postérieure.
      const limite = new Date(Date.parse(j) + FENETRE_MOTIFS_JOURS * MS_JOUR)
        .toISOString()
        .slice(0, 10);
      const jm = joursMotifs.find((d) => d >= j && d <= limite);
      const m = jm === undefined ? undefined : parJour.get(jm);
      if (
        m !== undefined &&
        v.non_indexe! > 0 &&
        Math.abs(m.somme - v.non_indexe!) <= v.non_indexe! * TOLERANCE_SOMME_MOTIFS &&
        m.exclus <= v.non_indexe!
      ) {
        const indexables = total - m.exclus;
        if (indexables > 0) return { part: (v.indexe! / indexables) * 100, jour: j };
      }
    }
    // Aucun jour comparable : le plus récent, signalé non comparable.
    if (jours.length > 0) {
      const j = jours[0]!;
      const v = parJour.get(j)!;
      return { part: (v.indexe! / (v.indexe! + v.non_indexe!)) * 100, jour: j, comparable: false };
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
    return etalonner(echantillon, await lireImportPages(db, maintenant), maintenant);
  } catch {
    return null;
  }
}

export interface MotifParJour {
  /** Jour (AAAA-MM-JJ, UTC). */
  readonly date: string;
  readonly motif: string;
  readonly nombre: number;
  /** `inspection` (chaque jour) ou `csv` (export déposé à la main) : deux séries jamais additionnées. */
  readonly source: string;
}

/**
 * Effectifs par motif d'exclusion depuis un jour donné, source par source (P-mesure-4 : motif qui grossit).
 * Totaux seulement (`famille` vide) : les lignes par famille recomptent les mêmes adresses.
 */
export async function lireMotifsParJour(
  db: Pick<PrismaClient, "seoMotifJour">,
  depuis: Date,
): Promise<MotifParJour[]> {
  const lignes = await db.seoMotifJour.findMany({
    where: {
      date: { gte: depuis },
      famille: "",
      NOT: LIGNES_ENRICHIES,
      source: { not: "bing_releve" },
    },
    select: { date: true, motif: true, nombre: true, source: true },
    take: 5000,
  });
  return lignes.map((l) => ({
    date: l.date.toISOString().slice(0, 10),
    motif: l.motif,
    nombre: l.nombre,
    source: l.source,
  }));
}
