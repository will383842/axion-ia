/**
 * Le catalogue 2027 : ses fichiers sur le stockage privé et les zones de sa dernière page. PUR : ni base, ni fichier.
 * Le PDF n'est JAMAIS dans le dépôt (public) : il se dépose avec `scripts/apporteurs/deposer-document-joint.ts`.
 */
import { CLE_R2_CATALOGUE_2027 } from "../../documents-prives";

/** Le fichier de l'imprimeur (pages de 216 × 303 mm). Absent : « Faire imprimer » reste caché. */
export const CLE_R2_CATALOGUE_2027_IMPRIMEUR = CLE_R2_CATALOGUE_2027.replace(
  "-fond.pdf",
  "-imprimeur.pdf",
);

export const PAGES_CATALOGUE = 16;

/** « bureau » : A4 ; « imprimeur » : 3 mm de fond perdu de chaque côté. */
export type SortieCatalogue = "bureau" | "imprimeur";

/** Décalage des zones (mm, vers la droite et vers le bas). */
export const DECALAGE_MM: Readonly<Record<SortieCatalogue, number>> = { bureau: 0, imprimeur: 3 };

/**
 * Zones de la dernière page, en mm depuis le coin haut gauche de la page A4 (cotes de la maquette, données
 * avec 3 mm de fond perdu, moins 3). `base` : la ligne de base du texte. `qr.cote` : le carré blanc du QR,
 * un module de marge compris ; le fond porte 3 mm de blanc de plus tout autour.
 */
export const ZONES = {
  nom: { x: 85.99, base: 155.41, largeur: 108.01, corpsPt: 14, graisse: 700, couleur: "#f7f3ea" },
  telephone: {
    x: 85.99,
    base: 165.91,
    largeur: 108.01,
    corpsPt: 27,
    graisse: 800,
    couleur: "#f7f3ea",
  },
  qr: { x: 19, y: 112.41, cote: 52, couleur: "#2a2520" },
} as const;

export interface ModeleCatalogue {
  readonly nom: string;
  /** `null` : rien n'est écrit à la place du numéro. */
  readonly telephone: string | null;
  readonly urlQr: string;
}
