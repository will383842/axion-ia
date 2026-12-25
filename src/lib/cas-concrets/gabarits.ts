/**
 * Du gain principal d'un cas à son GABARIT de page. Cinq gabarits, un par gain : même socle de données, mais
 * composition, visuel d'ouverture et ordre des blocs différents, pour que deux pages voisines ne se ressemblent pas.
 * Dans tous, l'ordre du texte reste : le gain, puis la tâche, puis le moyen. Module pur.
 */
import type { Gain } from "./types";

export const GABARITS = ["vitrine", "compte", "equipe", "journee", "tableau"] as const;
export type Gabarit = (typeof GABARITS)[number];

export const GABARIT_DU_GAIN: Readonly<Record<Gain, Gabarit>> = {
  chiffre_d_affaires: "vitrine",
  marges: "compte",
  charges_de_personnel: "equipe",
  productivite: "journee",
  rentabilite: "tableau",
};

/** L'idée visuelle de chaque gabarit, en une phrase (reprise dans la PR). */
export const IDEE_VISUELLE: Readonly<Record<Gabarit, string>> = {
  vitrine:
    "Chiffre d'affaires : une arche ouverte sur le lieu de travail, une courbe tracée à la main qui monte, un cachet safran incliné.",
  compte:
    "Marges : un extrait de compte en papier, incliné, posé sur la scène, avec la ligne qui bouge passée au feutre.",
  equipe:
    "Charges de personnel : premier écran sombre en plein cadre, l'équipe en silhouettes devant son planning.",
  journee:
    "Productivité : la journée de travail en frise de créneaux, la scène qui déborde du cadre en bas à droite.",
  tableau:
    "Rentabilité : un tableau de bord en tuiles de tailles inégales, la scène dans la grande tuile.",
};

export function gabaritDuGain(gain: Gain): Gabarit {
  return GABARIT_DU_GAIN[gain];
}
