/** REFONTE-507 — les 22 formations du catalogue, versées dans les données d'une convention. */
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";

import { CONVENTION_486, TRIPARTITE_486 } from "./cas-486.spec-util";

const HEURES: Record<string, number> = { "4h": 4, "1j": 7, "2j": 14 };

export const FORMATIONS_507 = FORMATIONS_V2.map((f) => ({
  numero: f.numero,
  champs: {
    intitule: f.titreFr,
    objectifs: [...f.objectifsFr],
    publicVise: f.publicViseFr,
    dureeHeures: HEURES[f.duree] ?? 14,
    prixHt: 1400 + f.numero * 100,
  },
}));

export function cas507(acompte: number) {
  return FORMATIONS_507.flatMap((f) => [
    {
      nom: `n° ${f.numero}`,
      tripartite: false,
      data: { ...CONVENTION_486, ...f.champs, acomptePercent: acompte },
    },
    {
      nom: `n° ${f.numero} tripartite`,
      tripartite: true,
      data: { ...TRIPARTITE_486, ...f.champs, acomptePercent: acompte },
    },
  ]);
}
