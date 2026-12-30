/**
 * Réseau d'apporteurs — les « Retours » (suggestion, difficulté, retour client), lot 6-E4.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_RETOURS_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, côté SERVEUR seulement. Éteint : ni écran, ni entrée de menu, ni ligne écrite.
 */
export function retoursActifs(): boolean {
  return process.env.APPORTEUR_RETOURS_ENABLED === "true";
}
