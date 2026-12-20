import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { preparerAnalyse2027 } from "./analyse";
import { preparerComparatif2027 } from "./comparatif";
import type { PreparerGabarit2027 } from "./types";

/**
 * Un module par gabarit. Chaque entrée vaut `preparerAnalyse2027` jusqu'à la livraison de sa
 * fiche, qui remplace SA ligne.
 */
export const GABARITS_2027: Record<GabaritArticle, PreparerGabarit2027> = {
  analyse: preparerAnalyse2027,
  guide: preparerAnalyse2027,
  comparatif: preparerComparatif2027,
  selection: preparerAnalyse2027,
  cas: preparerAnalyse2027,
  definition: preparerAnalyse2027,
  faq: preparerAnalyse2027,
  chiffres: preparerAnalyse2027,
};
