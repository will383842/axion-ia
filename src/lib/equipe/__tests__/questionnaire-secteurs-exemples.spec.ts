import { describe, expect, it } from "vitest";
import { GROUPES_MA_PAGE_V2, SECTEURS_MAX_V2, SECTEURS_MIN_V2 } from "../donnees/questionnaires";

describe("questionnaire : les secteurs sont des exemples", () => {
  it("le titre ne parle plus d'un nombre ; l'aide dit « exemples » et « tous les secteurs »", () => {
    expect(GROUPES_MA_PAGE_V2.secteurs.titre).toBe("Les secteurs que vous connaissez le mieux");
    expect(GROUPES_MA_PAGE_V2.secteurs.titre).not.toContain("de 2 à 5");
    const aide = GROUPES_MA_PAGE_V2.secteurs.aide ?? "";
    expect(aide).toContain("exemples");
    expect(aide).toContain("accompagne tous les secteurs");
  });
  it("la règle 2 à 5 est gardée : aucune réponse existante n'est invalidée", () => {
    expect(SECTEURS_MIN_V2).toBe(2);
    expect(SECTEURS_MAX_V2).toBe(5);
  });
});
