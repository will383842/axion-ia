/**
 * Fiche R9 · Couverture du maillage à 14 jours + alerte sous 80 %.
 * Fichier propre à `liens/` : `alertes/detecteurs.ts` n'est pas touché ; branché par le worker
 * (`passageLiens`). Des nombres seulement, jamais d'URL.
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

export interface DepartCouverture {
  /** Au moins un cycle complet du plan est terminé. */
  readonly cycleTermine: boolean;
  /** Temps écoulé depuis le premier passage (ms). */
  readonly ageMs: number;
}

/**
 * Alerte si la couverture est sous 80 %. Plan vide : pas d'alerte (rien n'est mesurable). Pas
 * d'alerte non plus avant la fin du premier cycle ou 14 jours : avant, un taux bas est normal.
 */
export function alerteCouverture(
  c: Couverture,
  depart: DepartCouverture,
): AlerteCouvertureLiens | null {
  if (!depart.cycleTermine && depart.ageMs < FENETRE_COUVERTURE_MS) return null;
  if (c.taux === null || c.taux >= SEUIL_COUVERTURE) return null;
  return {
    code: "liens_couverture_basse",
    plan: c.plan,
    couvertes: c.couvertes,
    pourcent: Math.floor(c.taux * 100),
  };
}
