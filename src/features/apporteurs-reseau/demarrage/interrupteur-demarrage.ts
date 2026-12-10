/**
 * Réseau d'apporteurs — l'interrupteur de « Bien démarrer » (lot DS-16).
 * Ouvre : la page `demarrer`, la lecture des cases pour l'Accueil et l'anneau.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_ESPACE_DEMARRAGE_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement (pas `NEXT_PUBLIC_`). Coolify pilote
 * l'allumage ; le code ne le pose jamais. Ne s'allume qu'une fois la table de la migration DS-15
 * (`apporteur_demarrage_etapes`) appliquée en production : éteint, AUCUNE lecture de la table n'a lieu.
 * Patron : `supports/interrupteur.ts`.
 */
export function demarrageActif(): boolean {
  return process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED === "true";
}
