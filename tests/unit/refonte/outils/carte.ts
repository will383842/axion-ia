/**
 * La carte de France de référence dans le HTML rendu d'une page : outils des gardes de valeurs.
 * Deux exceptions seulement, et DANS la figure de la carte : le libellé du siège dans la légende (charte, B11 bis :
 * « le siège (Grenoble) reste visible et nommé ») et les encarts d'outre-mer. Partout ailleurs, rien ne change.
 */
export const FIGURE_CARTE = /<figure\b[^>]*data-carte-france-unique[\s\S]*?<\/figure>/g;

/** Le HTML où seul « Siège · Grenoble » de la légende devient « Siège » : tout le reste de la carte est contrôlé. */
export const sansLibelleSiege = (html: string): string =>
  html.replace(FIGURE_CARTE, (carte) => carte.split("Siège · Grenoble").join("Siège"));

/** Le HTML sans la carte : ce que la page écrit elle-même. */
export const horsCarte = (html: string): string => html.replace(FIGURE_CARTE, " ");
