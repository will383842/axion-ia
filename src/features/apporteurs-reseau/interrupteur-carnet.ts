/**
 * Réseau d'apporteurs — l'interrupteur de « Ma liste » et du carnet.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CARNET_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, côté serveur seulement.
 */
export function carnetActif(): boolean {
  return process.env.APPORTEUR_CARNET_ENABLED === "true";
}
