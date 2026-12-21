/**
 * Marque de l'article test du plan 2027 (module PUR, sans aucune dépendance).
 * Séparé de `reglages-console` pour que `chaine/branchement/selection.ts` la lise sans importer
 * la console du plan (qui lit elle-même `selection.ts`).
 */

/** Marque posée dans `inputPayload` du job de test : jamais publié sans décision humaine. */
export const MARQUEUR_ESSAI_PLAN_2027 = "essaiPlan2027";

/** Le job porte-t-il la marque de l'article de test ? */
export function estEssaiPlan2027(inputPayload: unknown): boolean {
  return (
    typeof inputPayload === "object" &&
    inputPayload !== null &&
    !Array.isArray(inputPayload) &&
    (inputPayload as Record<string, unknown>)[MARQUEUR_ESSAI_PLAN_2027] === true
  );
}
