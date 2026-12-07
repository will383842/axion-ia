/**
 * Chemins re-notifiés manuellement aux moteurs (page d'accueil, hubs, prise de rendez-vous).
 * Le ping des articles de blog est déjà automatique à la publication.
 *
 * Une seule liste : l'action serveur l'envoie, l'écran l'affiche (elle ne peut plus diverger).
 */
export const CHEMINS_NOTIFIES = [
  "/fr",
  "/en",
  "/fr/interventions",
  "/en/interventions",
  "/fr/appel",
  "/en/book-a-call",
  "/fr/methodologie",
  "/fr/comparer",
  "/fr/stack-ia",
  "/fr/centre-aide",
] as const;
