/**
 * Verdict n° 2 (B3), avenant [X].18 (b) : nom de l'entreprise, nom, e-mail, téléphone et message du client d'une demande du régime ne sortent
 * QU'APRÈS l'acceptation. Le masque est posé ICI, à la lecture, donc il tient interrupteur éteint comme en cas d'erreur
 * de `lireGarde` (garde-lecture n'est qu'une couche en plus). Valeurs identiques à `garde-repository.ts`
 * (`REGIME_GARDE`, `ISSUE_ACCEPTEE`) : volontairement recopiées pour ne rien importer du dépôt de la garde ici.
 */
export const REGIME_OFFRE_LECTURE = "garde_v3";
export const ISSUE_OFFRE_ACCEPTEE_LECTURE = "acceptee";

export function coordonneesMasquees(regime: string | null, issue: string | null): boolean {
  return regime === REGIME_OFFRE_LECTURE && issue !== ISSUE_OFFRE_ACCEPTEE_LECTURE;
}
