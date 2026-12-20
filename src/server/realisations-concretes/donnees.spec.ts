import { describe, expect, it } from "vitest";
import { validerRealisations } from "./analyse-lots";
import { REALISATIONS } from "./donnees.generated";

describe("catalogue de situations (donnees.generated.ts)", () => {
  it("est valide", () => {
    expect(validerRealisations(REALISATIONS)).toEqual([]);
  });
  // Garde-fou : le catalogue réel compte plus de 600 fiches (628 à ce jour).
  it("compte au moins 600 fiches", () => {
    expect(REALISATIONS.length).toBeGreaterThanOrEqual(600);
  });
});
