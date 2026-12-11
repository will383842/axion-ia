/**
 * Réseau d'apporteurs — l'interrupteur des FICHES de support (Journée IA, services…).
 * Ouvre : le téléchargement des fiches PDF `supports/fiche/<clé>/pdf`.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_SUPPORTS_FICHES_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement (pas `NEXT_PUBLIC_`). Coolify pilote
 * l'allumage ; le code ne le pose jamais. Indépendant de celui de la carte de visite.
 */
export function supportsFichesActifs(): boolean {
  return process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED === "true";
}
