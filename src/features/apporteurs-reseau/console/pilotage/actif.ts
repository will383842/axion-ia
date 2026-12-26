/**
 * « Actif » : LA définition, et la seule du code (décision du 09/12) : au moins 1 € de vente, c'est-à-dire
 * de facture payée par une entreprise attribuée à l'apporteur. Module pur, sans aucun import : la console de
 * pilotage et l'entonnoir de la campagne vidéo le lisent tous deux.
 */
export const SEUIL_ACTIF_HT_CENTS = 100;

/** Le total hors taxes des ventes d'un apporteur (sur la période regardée) le rend-il actif ? */
export function estActif(ventesHtCents: number): boolean {
  return ventesHtCents >= SEUIL_ACTIF_HT_CENTS;
}
