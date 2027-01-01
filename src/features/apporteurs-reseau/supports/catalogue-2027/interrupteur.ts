/**
 * Le catalogue 2027 (carte de « Mes supports » et route PDF). ABSENT = ÉTEINT : allumé seulement si
 * `APPORTEUR_CATALOGUE_2027_ENABLED` vaut exactement "true". Site seulement, lu à chaque appel.
 */
export function catalogue2027Actif(): boolean {
  return process.env.APPORTEUR_CATALOGUE_2027_ENABLED === "true";
}
