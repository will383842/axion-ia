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

/**
 * Plafond fixe de publication (audit console volume-budget, 2026-12-16) : la plus basse des
 * deux sources réglées (variable d'environnement, réglage de la console `MAX_PUBLISH_PER_DAY`).
 * Avant, la variable d'environnement masquait la console même quand la console était plus basse,
 * alors que l'écran annonce « la plus basse gagne ». `null` = aucune des deux : rampe automatique.
 */
export function plafondPublicationFixe(envCap: number | null, valeurBase: unknown): number | null {
  const base =
    typeof valeurBase === "number" && Number.isFinite(valeurBase) && valeurBase > 0
      ? Math.floor(valeurBase)
      : null;
  if (envCap === null) return base;
  if (base === null) return envCap;
  return Math.min(envCap, base);
}
