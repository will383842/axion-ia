/**
 * Libellé long d'un bouton de pièce déjà générée : il passe à la ligne au lieu de sortir de sa carte.
 *
 * `.admin-button*` impose `white-space: nowrap` hors couche CSS : un utilitaire Tailwind y serait inerte, seul un style
 * direct l'emporte (même parti que `BlocAvenant`).
 */
export const STYLE_BOUTON_PIECE = {
  whiteSpace: "normal",
  paddingBlock: "var(--space-admin-2)",
} as const;
