/**
 * P-ia-faits-dates — ne plus publier « start-up » ni l'année de fondation dans `llms.txt`, ni
 * `foundingDate` dans le JSON-LD.
 *
 * ÉTEINT PAR DÉFAUT : la demande du 18/12 a été annulée le même jour par le dirigeant
 * (« ne touche pas »), alors que la fiche la porte encore. À lui de trancher avant d'allumer
 * `IDENTITE_SANS_DATE_CREATION_ENABLED` (exactement « true »).
 */
export function sansDateDeCreation(): boolean {
  return process.env.IDENTITE_SANS_DATE_CREATION_ENABLED === "true";
}
