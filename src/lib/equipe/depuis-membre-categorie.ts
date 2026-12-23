import type { Categorie } from "./types";

/**
 * Catégorie de la base (`TeamMember.category`, tirets bas) → catégorie du gabarit (tirets).
 * « autres » n'a pas de couleur propre : elle prend celle du partenaire (mocha, neutre).
 */
export function categoriePublique(categorieBase: string): Categorie {
  switch (categorieBase) {
    case "direction":
      return "direction";
    case "apporteur":
      return "apporteur";
    case "developpeur":
      return "developpeur";
    case "specialiste_ia":
      return "specialiste-ia";
    default:
      return "partenaire";
  }
}

const CATEGORIES_DU_CODE: ReadonlyArray<string> = [
  "direction",
  "apporteur",
  "developpeur",
  "specialiste_ia",
  "partenaire",
  "autres", // liste figée : garde son comportement d'avant (modèle partenaire)
];

/** Vrai si la catégorie de la base a un modèle de fiche propre dans le code. Sinon : modèle neutre. */
export function categorieAUnModele(categorieBase: string): boolean {
  return CATEGORIES_DU_CODE.includes(categorieBase);
}
