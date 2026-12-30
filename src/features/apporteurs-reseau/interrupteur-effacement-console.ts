/**
 * Effacer un apporteur depuis la console, et proposer le retrait des numéros vérifiés trop anciens.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_EFFACEMENT_CONSOLE_ENABLED` vaut exactement "true". Lu à CHAQUE
 * appel, côté serveur. Éteint : ni écran, ni lien, ni écriture.
 */
export function effacementConsoleActif(): boolean {
  return process.env.APPORTEUR_EFFACEMENT_CONSOLE_ENABLED === "true";
}
