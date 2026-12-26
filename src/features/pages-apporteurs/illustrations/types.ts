/** Types du catalogue d'illustrations (lot 0b2). `types.ts` du socle n'est pas modifié. Module pur. */

/** Données d'un dessin : toujours issues de la page (mots, déjà passés par les jetons, et nombres d'éléments). */
export interface DonneesDessin {
  mots: ReadonlyArray<string>;
  /** Nombre d'étapes, de scènes ou de cas de la page : le dessin en dépend. */
  nombre: number;
}

export type FamilleDessinee = "profil" | "metier" | "situation";

/** Couleurs permises, toutes servies par une classe de `pages-apporteurs-b2.css` (charte, aucun bleu). */
export type Teinte =
  | "paper"
  | "ivoire"
  | "sable"
  | "sable-fonce"
  | "peche"
  | "safran"
  | "or"
  | "braise"
  | "terracotta"
  | "brique"
  | "mocha"
  | "trait";
