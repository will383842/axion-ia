/** Bornes de « Contenus par jour » : celles du schéma serveur (`createCampaignFromWizard`, 1 à 1000). */
export const CONTENUS_PAR_JOUR_MIN = 1;
export const CONTENUS_PAR_JOUR_MAX = 1000;

/**
 * Lit la saisie de « Contenus par jour » et la ramène dans 1 à 1000.
 *
 * 🔴 Avant : `parseInt(valeur) || 1`, sans plafond. 1001 passait l'étape 3, l'étape 4 annonçait
 * « 1001/jour · ~901 $ », puis « Lancer la campagne » échouait au serveur (max 1000) avec un
 * message générique. Saisie vide ou illisible → 1 ; au-delà de 1000 → 1000.
 */
export function lireContenusParJour(saisie: string): number {
  const n = parseInt(saisie, 10);
  if (!Number.isFinite(n)) return CONTENUS_PAR_JOUR_MIN;
  return Math.min(CONTENUS_PAR_JOUR_MAX, n || CONTENUS_PAR_JOUR_MIN);
}

/** Vrai si la valeur retenue peut partir au serveur. */
export function contenusParJourValide(n: number): boolean {
  return Number.isInteger(n) && n >= CONTENUS_PAR_JOUR_MIN && n <= CONTENUS_PAR_JOUR_MAX;
}
