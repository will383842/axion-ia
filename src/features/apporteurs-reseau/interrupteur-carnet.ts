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

/**
 * Le BOUTON et le geste, sur le site : il faut en plus que la réception du réseau soit ouverte, sinon
 * l'accusé du CRM est refusé (503). Réglage posé sur le site seulement : l'envoi (worker) ne le lit pas.
 */
export function gesteTransmissionOuvert(): boolean {
  return transmissionPossible() && process.env.CRM_INBOUND_RESEAU_ENABLED === "true";
}
