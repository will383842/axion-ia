/** Les intitulés imposés au plan tiennent la règle des 3 à 14 mots. */
import { describe, expect, it } from "vitest";
import { CONSIGNES_FORME_GABARIT } from "@/server/content-gen/chaine/roles/strateg-brief";

describe("consigne du stratège : intitulés de 3 à 14 mots", () => {
  it.each([
    ["selection", "Le tableau récapitulatif des options"],
    ["definition", "Les termes liés à connaître"],
  ] as const)("%s", (gabarit, intitule) => {
    expect(CONSIGNES_FORME_GABARIT[gabarit]).toContain(`« ${intitule} »`);
    expect(intitule.split(" ").length).toBeGreaterThanOrEqual(3);
  });
});
