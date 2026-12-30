/**
 * Réseau d'apporteurs — l'interrupteur de « Mon kit à imprimer » (onglet de Mes supports, nouvel espace).
 * Ouvre : l'onglet « Mon kit » à la place d'« Imprimer » et `supports/kit/zip`. Sans effet tant que les flyers à
 * prix (`APPORTEUR_FLYERS_PRIX_ENABLED`) sont éteints : le kit perdrait La Journée IA et « Toutes nos offres ».
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_KIT_IMPRIMER_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement.
 */
export function kitImprimerActif(): boolean {
  return process.env.APPORTEUR_KIT_IMPRIMER_ENABLED === "true";
}
