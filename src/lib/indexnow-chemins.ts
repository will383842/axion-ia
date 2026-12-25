/**
 * Chemins re-notifiés manuellement aux moteurs (page d'accueil, hubs, prise de rendez-vous).
 * Le ping des articles de blog est déjà automatique à la publication.
 *
 * Version anglaise désactivée (301 vers le français) : aucune URL /en n'est notifiée.
 * Une seule liste : l'action serveur l'envoie, l'écran l'affiche (elle ne peut plus diverger).
 */
export const CHEMINS_NOTIFIES = [
  "/fr",
  "/fr/formations",
  "/fr/appel",
  "/fr/methodologie",
  "/fr/comparaisons",
  "/fr/stack-ia",
  "/fr/centre-aide",
] as const;
