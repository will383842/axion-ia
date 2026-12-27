/**
 * Réseau d'apporteurs — l'interrupteur de « Présenter un contact ».
 * Ouvre : le lien personnel, l'enregistrement « présenté par » et la liste des contacts présentés.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_COOPTATION_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, côté serveur seulement.
 */
export function challengesCooptationActifs(): boolean {
  return process.env.APPORTEUR_CHALLENGES_COOPTATION_ENABLED === "true";
}
