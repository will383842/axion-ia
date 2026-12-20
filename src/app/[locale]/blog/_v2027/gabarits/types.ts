import type { ReactNode } from "react";
import type { Releve } from "@/server/content-gen/blog/charger-releve";

export type BlocCorps2027 =
  { type: "html"; html: string } | { type: "noeud"; cle: string; noeud: ReactNode };

export interface EntreeGabarit2027 {
  html: string;
  titre: string;
  categorySlug: string | null;
  villeNom: string | null;
  releve?: Releve | null;
  pageUrl: string;
}

export interface SortieGabarit2027 {
  /** Les blocs "html" sont rendus en `.bl-prose`. */
  blocs: ReadonlyArray<BlocCorps2027>;
  /** ItemList, DefinedTerm, HowTo, Place… */
  jsonLdEnPlus: ReadonlyArray<Record<string, unknown>>;
  /** Clé de la feuille de `public/refonte/pages/`, ex. « blog-gabarit-selection ». */
  feuille: string | null;
  /**
   * Position de l'encart, comptée en BLOCS de `blocs` (0 = avant le premier), pas en sections
   * `<h2>`. À raccorder au rendu en C17. Ne jamais séparer `num-section` de son `<h2>`.
   */
  pointEncart?: number;
  systemeInterdit?: boolean;
  sansSommaire?: boolean;
}

export type PreparerGabarit2027 = (e: EntreeGabarit2027) => SortieGabarit2027;
