/**
 * Interrupteur d'affichage du bouton « Envoyer un e-mail » (parcours E1), pour les pages de console.
 *
 * Lit `process.env` directement : les pages sont aussi rendues par des tests en environnement
 * navigateur, où `@/env` refuse toute variable serveur. Les actions serveur gardent leur propre
 * contrôle (`server/email-manuel/brouillon.ts`) : ceci ne fait que montrer ou cacher le bouton.
 */
export function emailManuelAllume(): boolean {
  return process.env["EMAIL_MANUEL_ACTIF"] === "true";
}
