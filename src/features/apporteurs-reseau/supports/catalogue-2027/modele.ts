/**
 * Le catalogue 2027 : ses fichiers sur le stockage privé et les zones de la page 48. PUR : ni base, ni fichier.
 * Le PDF n'est JAMAIS dans le dépôt (public) : il se dépose avec `scripts/apporteurs/deposer-document-joint.ts`.
 */
import { CLE_R2_CATALOGUE_2027 } from "../../documents-prives";

/** Le fichier de l'imprimeur (pages de 216 × 303 mm). Absent : « Faire imprimer » reste caché. */
export const CLE_R2_CATALOGUE_2027_IMPRIMEUR = CLE_R2_CATALOGUE_2027.replace(
  "-fond.pdf",
  "-imprimeur.pdf",
);

export const PAGES_CATALOGUE = 48;

/** « bureau » : A4 ; « imprimeur » : 3 mm de fond perdu de chaque côté. */
export type SortieCatalogue = "bureau" | "imprimeur";

/** Décalage des zones (mm, vers la droite et vers le bas). */
export const DECALAGE_MM: Readonly<Record<SortieCatalogue, number>> = { bureau: 0, imprimeur: 3 };

/** Zones de la page 48, en mm depuis le coin haut gauche de la page A4. */
export const ZONES = {
  nom: { x: 16, y: 138.9, largeur: 128, hauteur: 8.5, corpsPt: 20, couleur: "#faf8f3" },
  telephone: { x: 16, y: 149.4, largeur: 128, hauteur: 13, corpsPt: 24, couleur: "#ffd27a" },
  qr: { x: 159.5, y: 125.3, cote: 27, couleur: "#1c1917" },
} as const;

export interface ModeleCatalogue {
  readonly nom: string;
  /** `null` : rien n'est écrit à la place du numéro. */
  readonly telephone: string | null;
  readonly urlQr: string;
}
