/**
 * Constat 10 (audit CG 2026-12-16) — `MAX_PUBLISH_PER_DAY` non numérique donnait
 * `NaN`, et `compte > NaN` est toujours faux : plus aucun plafond de publication.
 * Rend l'entier positif lu, ou `null` (variable absente, vide, non numérique,
 * nulle ou négative) : l'appelant retombe alors sur la base puis sur la rampe.
 */
export function lirePlafondPublicationEnv(brut: string | undefined): number | null {
  if (brut === undefined) return null;
  const texte = brut.trim();
  if (!/^\d+$/.test(texte)) return null;
  const valeur = Number.parseInt(texte, 10);
  return Number.isFinite(valeur) && valeur > 0 ? valeur : null;
}
