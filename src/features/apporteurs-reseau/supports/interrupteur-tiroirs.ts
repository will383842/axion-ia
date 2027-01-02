/**
 * Réseau d'apporteurs — l'interrupteur des « quatre tiroirs » de « Mes supports » (nouvel espace).
 * Ouvre : la page rangée par « À qui parlez-vous ? » et la page de chaque support. Éteint : page d'avant.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_SUPPORTS_TIROIRS_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement, sur le site.
 */
export function tiroirsSupportsActifs(): boolean {
  return process.env.APPORTEUR_SUPPORTS_TIROIRS_ENABLED === "true";
}
