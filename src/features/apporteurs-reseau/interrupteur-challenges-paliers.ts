/**
 * Réseau d'apporteurs — l'interrupteur des challenges 2027 à plusieurs niveaux (lot 5-B2).
 * Ouvre : le constat, le versement et l'ajustement par paliers, sur le site ET sur le worker.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_PALIERS_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel. Éteint : un challenge à un seul seuil se calcule exactement comme avant.
 */
export function challengesPaliersActifs(): boolean {
  return process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED === "true";
}
