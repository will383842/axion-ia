/** Taux de citation d'un moteur avec intervalle de Wilson à 95 %. Échantillon nul : « indisponible », jamais 0. */
import { borneBasseWilson, borneHauteWilson } from "../../../../seo-pilotage/opportunites/wilson";

/** Celui des autres intervalles à 95 % du dépôt ; le défaut de `wilson.ts` (1,645) est à 90 %. */
const Z_95 = 1.96;

export interface TauxCitation {
  readonly taux: number;
  readonly bas: number;
  readonly haut: number;
  readonly n: number;
}

export function tauxCitation(citees: number, posees: number): TauxCitation | "indisponible" {
  if (!(posees > 0)) return "indisponible";
  return {
    taux: Math.min(Math.max(citees, 0), posees) / posees,
    bas: borneBasseWilson(citees, posees, Z_95),
    haut: borneHauteWilson(citees, posees, Z_95),
    n: posees,
  };
}
