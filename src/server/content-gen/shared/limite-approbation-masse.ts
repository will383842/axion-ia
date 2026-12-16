/**
 * Approbation en masse des fiches : plafond par passage.
 * Approuver marque les fiches « relues par un humain » ; au-delà de 20 par passage,
 * la relecture n'est plus crédible. SSOT partagée par l'action serveur et l'écran.
 */
export const LIMITE_APPROBATION_MASSE = 20;

export function messageConfirmationApprobationMasse(): string {
  return `Approuver et PUBLIER en masse au plus ${LIMITE_APPROBATION_MASSE} contenus en relecture dont le score atteint le minimum saisi ? Ces ${LIMITE_APPROBATION_MASSE} fiches au maximum seront considérées comme relues par un humain, puis mises en ligne à la prochaine fenêtre de publication. Relancez pour les suivantes.`;
}
