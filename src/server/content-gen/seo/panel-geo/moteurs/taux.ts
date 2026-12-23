/** Taux de citation d'un moteur avec intervalle de Wilson. Échantillon nul : « indisponible », jamais 0. */
import { borneBasseWilson, borneHauteWilson } from "../../../../seo-pilotage/opportunites/wilson";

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
    bas: borneBasseWilson(citees, posees),
    haut: borneHauteWilson(citees, posees),
    n: posees,
  };
}
