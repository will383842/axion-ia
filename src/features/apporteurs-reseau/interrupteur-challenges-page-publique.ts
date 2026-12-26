/**
 * Réseau d'apporteurs — l'interrupteur des challenges, côté pages publiques.
 * Ouvre : la lecture du challenge en cours pour le public et le rafraîchissement de ces pages.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED` vaut
 * exactement "true". Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement. À poser
 * sur le site ET sur le worker (le passage horaire rafraîchit les pages au changement de jour).
 */
export function challengesPagePubliqueActifs(): boolean {
  return process.env.APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED === "true";
}
