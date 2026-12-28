/**
 * Réseau d'apporteurs — l'interrupteur de « Ma liste » et du carnet.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CARNET_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, côté serveur seulement.
 */
export function carnetActif(): boolean {
  return process.env.APPORTEUR_CARNET_ENABLED === "true";
}

/**
 * « Transmettre à Axion-IA.com » (lot 10-E2), réglage séparé, ABSENT = ÉTEINT. Exige aussi que les
 * retours du CRM (refus, effacements, lot 10-E1) puissent être reçus : sans le secret qui les
 * authentifie, la réception les refuse tous, et rien ne doit partir. Vaut pour le bouton ET l'envoi.
 */
export function transmissionPossible(): boolean {
  return (
    carnetActif() &&
    process.env.APPORTEUR_CARNET_TRANSMISSION_ENABLED === "true" &&
    Boolean(process.env.SITE_SYNC_HMAC_SECRET?.trim())
  );
}
