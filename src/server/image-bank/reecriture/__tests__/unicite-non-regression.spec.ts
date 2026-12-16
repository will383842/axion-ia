// @vitest-environment node
// G9-11, plan §6 : non-régression sur un jeu FIGÉ de fiches validées. Un seuil
// dépassé (ou un calcul devenu aveugle) fait échouer ce fichier.

import { describe, expect, it } from "vitest";

import { charger } from "./charger-script";
import { FICHE_AUDIT, FICHE_DESORDRE } from "./fiches-exemples";

const VALIDEES = [
  { slug: "audit", ...FICHE_AUDIT },
  { slug: "desordre", ...FICHE_DESORDRE },
];

describe("unicité du jeu figé", () => {
  it("reste sous les seuils", async () => {
    const { mesurer } = await charger("unicite.mjs");
    expect(mesurer(VALIDEES)).toEqual({ total: 2, en_echec: 0, par_champ: {}, fiches: [] });
  });

  it("voit une copie", async () => {
    const { mesurer } = await charger("unicite.mjs");
    const mesure = mesurer([...VALIDEES, { ...VALIDEES[0], slug: "copie" }]);
    expect(mesure.en_echec).toBe(2);
    expect(mesure.par_champ.description).toBe(2);
  });
});
