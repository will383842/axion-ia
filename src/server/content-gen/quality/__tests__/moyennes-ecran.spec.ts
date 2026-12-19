import { describe, expect, it } from "vitest";

import { moyenneOuNull, moyennePondereeOuNull } from "../moyennes-ecran";

describe("moyennes de l'écran qualité", () => {
  it("aucune donnée = null (affiché « — »), un vrai 0 reste 0", () => {
    expect(moyenneOuNull([])).toBeNull();
    expect(moyenneOuNull([0, 0])).toBe(0);
    expect(moyenneOuNull([80, 91])).toBe(86);
  });

  it("moyenne pondérée : les jours sans donnée ne tirent pas vers 0", () => {
    expect(moyennePondereeOuNull([])).toBeNull();
    expect(moyennePondereeOuNull([{ count: 3, valeur: null }])).toBeNull();
    expect(moyennePondereeOuNull([{ count: 2, valeur: 0 }])).toBe(0);
    expect(
      moyennePondereeOuNull([
        { count: 1, valeur: 80 },
        { count: 5, valeur: null },
      ]),
    ).toBe(80);
  });
});
