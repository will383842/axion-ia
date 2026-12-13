/**
 * Réseau d'apporteurs — l'interrupteur de « Mon kit réseaux » (4e famille du hub « Mes supports »).
 * Ouvre : la famille dans le hub, la page parcours `supports/kit-reseaux` et les images `…/<pièce>/png`.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_KIT_RESEAUX_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement (pas `NEXT_PUBLIC_`). Coolify pilote
 * l'allumage ; le code ne le pose jamais. Indépendant des deux autres interrupteurs de supports.
 */
export function kitReseauxActif(): boolean {
  return process.env.APPORTEUR_KIT_RESEAUX_ENABLED === "true";
}
