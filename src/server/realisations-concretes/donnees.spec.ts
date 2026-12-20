import { describe, expect, it } from "vitest";
import { validerRealisations } from "./analyse-lots";
import { REALISATIONS } from "./donnees.generated";

describe("catalogue de situations (donnees.generated.ts)", () => {
  it("est valide", () => {
    expect(validerRealisations(REALISATIONS)).toEqual([]);
  });
  // ROUGE volontaire tant que le pilote n'a pas généré les vraies données (fixture : 3 fiches).
  it("compte au moins 600 fiches", () => {
    expect(REALISATIONS.length).toBeGreaterThanOrEqual(600);
  });
});
