/**
 * Résumé du dossier de passage pour le chef (L12) : le chef (Opus) lit ce résumé, les
 * spécialistes gardent le dossier complet. Pur et déterministe : aucune lecture, aucun appel.
 *
 * Règles :
 * - tout tableau est ramené au « top N » (N = 20 d'abord) et son effectif d'origine est noté
 *   dans `coupes` ; un chemin absent de `coupes` n'a pas été coupé (une chaîne > 300 caractères est coupée à 299 + « … » et notée de même) ;
 * - une section « indisponible » reste « indisponible » (jamais zéro, jamais retirée) ;
 * - les totaux, les alertes et les sections inconnues (suivi des corrections, budget restant…)
 *   passent tels quels, réduits par la même règle : le résumé ne dépend pas de la liste des sections ;
 * - taille ≤ TAILLE_MAX_RESUME octets (≈ 30 000 jetons) : si le top 20 ne suffit pas, N diminue.
 * Contient des requêtes de recherche, comme le dossier : ne jamais l'écrire dans le dépôt public.
 */
import type { Dossier } from "./dossier";

/** 120 Ko ≈ 30 000 jetons. */
export const TAILLE_MAX_RESUME = 120_000;
export const TOP_RESUME = 20;
const LONGUEUR_TEXTE_MAX = 300;

export interface ResumeDossier {
  format: "resume";
  /** Effectif d'origine de chaque tableau coupé, par chemin (`requetes.principales`). */
  coupes: Record<string, number>;
  /** Plus petit N utilisé (20 sauf si la taille a forcé à réduire). */
  top: number;
  [section: string]: unknown;
}

function reduire(v: unknown, top: number, chemin: string, coupes: Record<string, number>): unknown {
  if (typeof v === "string") {
    if (v.length <= LONGUEUR_TEXTE_MAX) return v;
    // Texte coupé : marque visible « … » ET effectif d'origine (en caractères) dans `coupes`.
    coupes[chemin] = v.length;
    return `${v.slice(0, LONGUEUR_TEXTE_MAX - 1)}…`;
  }
  if (Array.isArray(v)) {
    if (v.length > top) coupes[chemin] = v.length;
    return v.slice(0, top).map((x, i) => reduire(x, top, `${chemin}[${i}]`, coupes));
  }
  if (v !== null && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        reduire(x, top, chemin ? `${chemin}.${k}` : k, coupes),
      ]),
    );
  }
  return v;
}

/** Noms réservés au résumé ; une section du dossier qui les porterait est renommée `dossier_<nom>`. */
const NOMS_RESERVES = ["format", "coupes", "top"];

function sansCollision(corps: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(corps).map(([k, x]) => [NOMS_RESERVES.includes(k) ? `dossier_${k}` : k, x]),
  );
}

const taille = (o: unknown) => Buffer.byteLength(JSON.stringify(o));

export function resumerDossier(d: Dossier): ResumeDossier {
  for (let top = TOP_RESUME; top >= 1; top = top > 1 ? Math.floor(top / 2) : 0) {
    const coupes: Record<string, number> = {};
    const corps = reduire(d, top, "", coupes) as Record<string, unknown>;
    const r: ResumeDossier = { ...sansCollision(corps), format: "resume", coupes, top };
    if (taille(r) <= TAILLE_MAX_RESUME || top === 1) return r;
  }
  /* istanbul ignore next : la boucle rend toujours à top = 1 */
  throw new Error("résumé impossible");
}
