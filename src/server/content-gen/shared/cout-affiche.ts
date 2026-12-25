/**
 * Coût affiché à l'écran pour un contenu produit (estimation prudente, pas une mesure).
 *
 * Même valeur que la constante prudente de `plan-365/reprise.ts` (1,5 $) ; elle n'est pas
 * importée de là pour que ce fichier reste sans dépendance serveur (il sert aussi côté écran).
 * Ce n'est PAS la réservation maximale par contenu (3 $) : celle-ci n'est pas un coût moyen.
 */

export const COUT_AFFICHE_PAR_CONTENU_USD = 1.5;

/** Nombre de jours sur lequel le volume est annoncé (un mois de production). */
export const JOURS_VOLUME_AFFICHE = 30;

export const TEXTE_ESTIMATION_COUT =
  "Environ 1,50 $ par contenu : estimation prudente, pas une mesure. La dépense réelle est arrêtée chaque jour par le plafond de dépense ; les contenus en trop sont reportés.";

/** Coût affiché pour un nombre de contenus. */
export function coutAfficheUsd(contenus: number): number {
  return Math.max(0, contenus) * COUT_AFFICHE_PAR_CONTENU_USD;
}
