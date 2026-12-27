/**
 * Réseau d'apporteurs — l'interrupteur de l'onglet « La Journée IA » du nouvel espace.
 * Ouvre : l'entrée du menu et la vue « La Journée IA » (espace V10 seulement).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_ONGLET_JOURNEE_IA_ENABLED` vaut exactement
 * "true". Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement.
 */
export function ongletJourneeIaActif(): boolean {
  return process.env.APPORTEUR_ONGLET_JOURNEE_IA_ENABLED === "true";
}
