/**
 * Les flyers à remplir (route PDF). ABSENT = ÉTEINT : allumé seulement si `APPORTEUR_FLYERS_A5_ENABLED`
 * vaut exactement "true". Site seulement, lu à chaque appel.
 */
export function flyersA5Actifs(): boolean {
  return process.env.APPORTEUR_FLYERS_A5_ENABLED === "true";
}
