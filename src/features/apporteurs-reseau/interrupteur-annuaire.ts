/**
 * Réseau d'apporteurs — l'interrupteur de l'annuaire des entreprises (V4-05).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_ANNUAIRE_ENABLED` vaut exactement "true".
 * Lu à chaque appel, côté serveur seulement. Coolify pilote l'allumage ; le code ne le pose jamais.
 */
export function annuaireActif(): boolean {
  return process.env.APPORTEUR_ANNUAIRE_ENABLED === "true";
}
