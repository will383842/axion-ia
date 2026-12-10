/**
 * Réseau d'apporteurs — l'interrupteur de la console V10 (barre de section, fil d'Ariane, peau 15 px).
 * Ouvre : la barre de section et le fil d'Ariane des pages apporteurs et candidats de la console.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CONSOLE_V10_ENABLED` vaut exactement "true"
 * (« TRUE », « 1 », « true » entouré d'espaces : éteint). Lu à CHAQUE appel, jamais figé à l'import.
 * Côté SERVEUR seulement (pas `NEXT_PUBLIC_`). Coolify pilote l'allumage ; le code ne le pose jamais.
 * Éteint : l'ancienne sous-navigation `SousNavApporteurs` est rendue, strictement inchangée.
 */
export function consoleV10Active(): boolean {
  return process.env.APPORTEUR_CONSOLE_V10_ENABLED === "true";
}
