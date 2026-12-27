/** `APPORTEUR_PILOTAGE_CONSOLE_ENABLED`, ÉTEINT par défaut : exactement « true », lu à chaque appel. */
export function pilotageConsoleActif(): boolean {
  return process.env.APPORTEUR_PILOTAGE_CONSOLE_ENABLED === "true";
}
