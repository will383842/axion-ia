/**
 * Lots de mots-clés neufs, ajoutés au vivier (donc à l'amorçage) seulement quand leur
 * interrupteur est allumé dans l'environnement qui charge le vivier.
 */
import { KW_S2_COMPARATIFS_DEFINITIONS } from "./s2-comparatifs-definitions";
import { KW_S5_PROBLEMES } from "./s5-problemes-temps-cout";
import type { KeywordSeed } from "./types";

export function lotsAllumes(env: Readonly<Record<string, string | undefined>>): KeywordSeed[] {
  return [
    ...(env["SUJETS_MOTCLE_PAR_TYPE_ENABLED"] === "true" ? KW_S2_COMPARATIFS_DEFINITIONS : []),
    ...(env["SUJETS_MOTS_CLES_PROBLEMES_ENABLED"] === "true" ? KW_S5_PROBLEMES : []),
  ];
}
