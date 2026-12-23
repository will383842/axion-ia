/**
 * Mots-clés à écrire en base par l'amorçage : le vivier, plus les lots neufs quand leur
 * interrupteur est allumé dans l'environnement qui lance l'amorçage.
 */
import { ALL_KEYWORD_SEEDS } from "./master";
import { KW_S2_COMPARATIFS_DEFINITIONS } from "./s2-comparatifs-definitions";
import { KW_S5_PROBLEMES } from "./s5-problemes-temps-cout";
import type { KeywordSeed } from "./types";

export function seedsAAmorcer(
  env: Readonly<Record<string, string | undefined>>,
): readonly KeywordSeed[] {
  return [
    ...ALL_KEYWORD_SEEDS,
    ...(env["SUJETS_MOTCLE_PAR_TYPE_ENABLED"] === "true" ? KW_S2_COMPARATIFS_DEFINITIONS : []),
    ...(env["SUJETS_MOTS_CLES_PROBLEMES_ENABLED"] === "true" ? KW_S5_PROBLEMES : []),
  ];
}
