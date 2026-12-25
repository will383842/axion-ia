/**
 * Années acceptées par l'export DAS2 des commissions d'apporteurs.
 * Une seule source : la route d'export refuse hors de cette plage, la page des commissions
 * ne propose que des années de cette plage (jamais un lien qui répondrait « Année invalide. »).
 */

export const PREMIERE_ANNEE_DAS2 = 2026;
export const DERNIERE_ANNEE_DAS2 = 2100;

export function anneeDas2Permise(annee: number): boolean {
  return Number.isInteger(annee) && annee >= PREMIERE_ANNEE_DAS2 && annee <= DERNIERE_ANNEE_DAS2;
}

/** Les années à proposer en lien : l'année en cours et la précédente, si permises. */
export function anneesDas2Proposees(anneeEnCours: number): number[] {
  return [anneeEnCours - 1, anneeEnCours].filter(anneeDas2Permise);
}
