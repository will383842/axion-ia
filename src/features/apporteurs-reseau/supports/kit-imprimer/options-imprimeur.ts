/**
 * Les réglages à choisir chez un imprimeur, document par document.
 *
 * Formats, pliage et papier des flyers relus sur le site de Vistaprint le 31/12/2026 (rubriques « Caractéristiques et
 * gabarit » et « Options du produit ») ; le dépliant y est un flyer à deux volets. Aucun prix d'impression, jamais.
 */
import type { CleKit } from "./documents";

export interface OptionsImpression {
  readonly produit: string;
  readonly format: string;
  readonly sens: string;
  readonly papier: string;
  readonly impression: string;
}

const FLYER: OptionsImpression = {
  produit: "Flyers",
  format: "A4, 210 × 297 mm",
  sens: "Vertical",
  papier: "Mat, 170 g",
  impression: "Recto verso, en couleur",
};

export const OPTIONS_IMPRIMEUR: Readonly<Record<CleKit, OptionsImpression>> = {
  carte: {
    produit: "Cartes de visite",
    format: "85 × 55 mm",
    sens: "Horizontal",
    papier: "Mat, 300 g ou plus, sans vernis",
    impression: "Recto verso, en couleur",
  },
  depliant: {
    produit: "Flyers, pliage « Deux volets »",
    format: "A5 une fois plié, 148 × 210 mm",
    sens: "Vertical",
    papier: "Mat, 170 g",
    impression: "Recto verso, en couleur",
  },
  "journee-ia": FLYER,
  formations: FLYER,
  automatisations: FLYER,
};
