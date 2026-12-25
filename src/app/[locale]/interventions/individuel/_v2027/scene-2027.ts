/** Textes propres à /fr/interventions/individuel v2027 (vague 2, 22/12/2026) : étiquettes du visuel, aiguillage. */
export const TABLE = {
  expert: "Un expert",
  vous: "Vous",
  pastille: { gras: "Une journée", suite: "à deux" },
  lieu: "Partout en France",
} as const;

export const AIGUILLAGE = {
  ou: "ou",
  /** Question posée en tête de chaque carte, dans l'ordre des formats de `contenu-2027.ts`. */
  questions: ["Vous tenez un poste ?", "Vous dirigez ?"],
  suite: "Voir ce format",
} as const;

export const OBJECTIF_INDIVIDUEL = {
  gras: "L’objectif : plus d’activité avec la même équipe.",
  suite: "L’IA est le moyen, votre poste est le point de départ.",
} as const;
