/**
 * Réseau d'apporteurs — l'interrupteur du code neuf des challenges 2027 (paliers, réglages,
 * origine, versements). Lu à chaque appel, sur le site ET sur le worker.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_PALIERS_ENABLED` vaut exactement "true".
 */
export function challengesPaliersActifs(): boolean {
  return process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED === "true";
}
