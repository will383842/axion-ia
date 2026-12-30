/**
 * Les réglages à choisir chez un imprimeur, document par document.
 *
 * ⚠️ À CONFIRMER AVANT ALLUMAGE. Tout ce fichier vient de résumés de recherche du 29/12/2026 : le site de
 * Vistaprint n'a pas pu être ouvert, et le fond perdu d'un flyer A4 n'est pas connu (aucun chiffre n'en est
 * écrit ici, ni ailleurs sur la page). Une personne doit déposer un fichier d'essai et relire chaque ligne avant
 * d'allumer `APPORTEUR_KIT_IMPRIMER_ENABLED`. Aucun prix d'impression, jamais.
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
    produit: "Dépliants",
    format: "A5 une fois plié, 2 volets",
    sens: "Vertical",
    papier: "Mat, 170 g",
    impression: "Recto verso, en couleur",
  },
  "journee-ia": FLYER,
  formations: FLYER,
  automatisations: FLYER,
};
