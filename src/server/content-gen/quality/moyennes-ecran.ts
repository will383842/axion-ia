/**
 * Moyennes de l'écran `content-gen/quality` : « aucune donnée » (`null`) est distingué d'un vrai 0.
 * Calcul pur, sans lecture.
 */

/** Moyenne arrondie ; `null` s'il n'y a aucune valeur (jamais 0 par défaut). */
export function moyenneOuNull(xs: ReadonlyArray<number>): number | null {
  if (xs.length === 0) return null;
  return Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
}

/** Moyenne des jours qui ont une valeur, pondérée par leur effectif ; `null` si aucun jour n'en a. */
export function moyennePondereeOuNull(
  jours: ReadonlyArray<{ readonly count: number; readonly valeur: number | null }>,
): number | null {
  let somme = 0;
  let poids = 0;
  for (const j of jours) {
    if (j.valeur === null) continue;
    somme += j.valeur * j.count;
    poids += j.count;
  }
  return poids === 0 ? null : Math.round(somme / poids);
}
