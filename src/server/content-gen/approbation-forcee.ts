/**
 * « Approuver quand même » (C52, décision de Will du 22/12/2026) : l'admin approuve ET publie en
 * ignorant TOUTE la porte qualité (forme ET fond). Module pur, partagé par l'action de la console
 * (`approveReviewEnForcant`) et par le worker de publication, pour que le worker ne re-bloque pas.
 *
 * Trace : dans `reviewNotes` (champ existant, aucune migration). Ce n'est PAS une dérogation de
 * l'interdit de doctrine de surface (marque, droit, prix…) : il reste vérifié, voir l'action.
 */

export const MARQUEUR_APPROBATION_FORCEE = "Approuvé en forçant par l'admin le ";

/** Texte écrit dans `reviewNotes` : « Approuvé en forçant par l'admin le 22/12/2026 ». */
export function notesApprobationForcee(le: Date): string {
  const jour = String(le.getUTCDate()).padStart(2, "0");
  const mois = String(le.getUTCMonth() + 1).padStart(2, "0");
  return `${MARQUEUR_APPROBATION_FORCEE}${jour}/${mois}/${le.getUTCFullYear()}`;
}

/**
 * Vrai si la publication d'une fiche doit ignorer la porte qualité : une personne a approuvé
 * (`reviewedBy`) ET le job porte `forcer: true`. Jamais sans approbation humaine.
 *
 * Le texte de `reviewNotes` n'est PAS une preuve : le champ « notes » d'`approveReview` est libre,
 * donc la trace y est fabricable (relecture Opus de #4462). Un rattrapage qui reconstruit le job
 * sans le drapeau ne bénéficie donc pas du forçage : c'est l'échec sûr.
 */
export function estApprobationForcee(p: {
  forcer?: boolean | null;
  reviewedBy: string | null | undefined;
  reviewNotes?: string | null | undefined;
}): boolean {
  return Boolean(p.reviewedBy) && p.forcer === true;
}
