// E-MAILS NON RANGÉS : motifs et raisons écrits par le relevé. Les valeurs tenues par la base sont dans
// `valeurs.ts` ; les libellés affichés appartiennent à l'écran.

/** Pourquoi une ligne a été retirée automatiquement (`rangeMotif`). */
export type MotifRangement = "message-range" | "fiche-creee";

/** Pourquoi un message n'est pas gardé : seul le nombre l'est, par jour. */
export const RAISONS_EXCLUSION = [
  "notre-domaine",
  "robot",
  "newsletter",
  "code-connexion",
  "adresse-ecartee",
  "expediteur-illisible",
  "spam-autre",
] as const;
export type RaisonExclusion = (typeof RAISONS_EXCLUSION)[number];
