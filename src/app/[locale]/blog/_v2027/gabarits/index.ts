import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { preparerAnalyse2027 } from "./analyse";
import { preparerGuide2027 } from "./guide";
import { preparerSelection2027 } from "./selection";
import { preparerCas2027 } from "./cas";
import { preparerComparatif2027 } from "./comparatif";
import { preparerDefinition2027 } from "./definition";
import { preparerFaq2027 } from "./faq";
import { preparerChiffres2027 } from "./chiffres";
import type { PreparerGabarit2027 } from "./types";

/**
 * Un module par gabarit. Chaque entrée vaut `preparerAnalyse2027` jusqu'à la livraison de sa
 * fiche, qui remplace SA ligne.
 */
export const GABARITS_2027: Record<GabaritArticle, PreparerGabarit2027> = {
  analyse: preparerAnalyse2027,
  guide: preparerGuide2027,
  comparatif: preparerComparatif2027,
  selection: preparerSelection2027,
  cas: preparerCas2027,
  definition: preparerDefinition2027,
  faq: preparerFaq2027,
  chiffres: preparerChiffres2027,
};
