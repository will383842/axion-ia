// Réseau d'apporteurs — les phrases d'une commission dont la présentation est vérifiée par l'équipe.
// Module PUR (aucune importation) : les deux écrans de l'espace (actuel et V10) disent la même chose.
// Mots simples, aucun mot juridique. Une commission écartée n'a pas de phrase ici : sa notification est à part.

/** Où en est la vérification d'une commission de la PROPRE présentation de l'apporteur. */
export type VerificationVue = { phase: "en_cours"; avantLe: Date | null } | { phase: "terminee" };

export const TEXTES_VERIFICATION = {
  enCoursAvecDate: (date: string) =>
    `Votre virement attend la fin d'un examen, au plus tard le ${date}.`,
  enCoursSansDate: "En cours de vérification. Nous revenons vers vous.",
  terminee: "Vérification terminée. Votre commission suit son cours.",
} as const;

/** La phrase à afficher ; `formater` met la date au format de l'écran (jamais de date dépassée ici). */
export function texteVerification(v: VerificationVue, formater: (d: Date) => string): string {
  if (v.phase === "terminee") return TEXTES_VERIFICATION.terminee;
  return v.avantLe
    ? TEXTES_VERIFICATION.enCoursAvecDate(formater(v.avantLe))
    : TEXTES_VERIFICATION.enCoursSansDate;
}
