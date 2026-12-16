/**
 * Fiche R9 · Couverture du maillage à 14 jours + alerte sous 80 %.
 * Fichier propre à `liens/` : `alertes/detecteurs.ts` n'est pas touché ; le branchement viendra
 * du worker. Des nombres seulement, jamais d'URL.
 */
import type { PageVue } from "./rotation";

export const FENETRE_COUVERTURE_MS = 14 * 24 * 3_600_000;
export const SEUIL_COUVERTURE = 0.8;

export interface Couverture {
  readonly plan: number;
  readonly couvertes: number;
  /** Part entre 0 et 1 ; `null` si le plan est vide (rien à mesurer). */
  readonly taux: number | null;
}

/** Pages du plan lues dans les 14 derniers jours. */
export function lireCouverture(
  plan: ReadonlyArray<string>,
  pages: Readonly<Record<string, PageVue>>,
  maintenant: number = Date.now(),
): Couverture {
  const uniques = [...new Set(plan)];
  const limite = maintenant - FENETRE_COUVERTURE_MS;
  const couvertes = uniques.filter((c) => (pages[c]?.vu ?? -Infinity) >= limite).length;
  return {
    plan: uniques.length,
    couvertes,
    taux: uniques.length === 0 ? null : couvertes / uniques.length,
  };
}

export interface AlerteCouvertureLiens {
  readonly code: "liens_couverture_basse";
  readonly plan: number;
  readonly couvertes: number;
  readonly pourcent: number;
}

/** Alerte si la couverture est sous 80 %. Plan vide : pas d'alerte (rien n'est mesurable). */
export function alerteCouverture(c: Couverture): AlerteCouvertureLiens | null {
  if (c.taux === null || c.taux >= SEUIL_COUVERTURE) return null;
  return {
    code: "liens_couverture_basse",
    plan: c.plan,
    couvertes: c.couvertes,
    pourcent: Math.floor(c.taux * 100),
  };
}
