import { describe, expect, it } from "vitest";
import { CODES_FOND, classerFondForme, tousForme } from "./fond-forme";

describe("classerFondForme", () => {
  it.each([...CODES_FOND])("%s vaut fond", (code) => {
    expect(classerFondForme(code)).toBe("fond");
  });

  it("couvre les défauts graves de la chaîne et les critères de fond de la porte", () => {
    for (const c of [
      "texte_cache",
      "chiffre_sans_source",
      "regle_de_marque",
      "B01",
      "B03",
      "B04",
    ]) {
      expect(CODES_FOND.has(c)).toBe(true);
    }
  });

  it("un code inconnu vaut forme", () => {
    expect(classerFondForme("code_qui_nexiste_pas")).toBe("forme");
    expect(classerFondForme("")).toBe("forme");
  });

  it.each([
    "longueur_hors_fourchette",
    "h2",
    "meta",
    "faq_trop_courte",
    "cta_multiple",
    "B05",
    "B06",
    "B08",
    "B10",
    "B11",
    "B11a",
    "B12",
    "B13",
    "B17",
  ])("%s (forme connue) vaut forme", (code) => {
    expect(classerFondForme(code)).toBe("forme");
  });
});

describe("tousForme", () => {
  it("vrai pour une liste vide ou purement de forme", () => {
    expect(tousForme([])).toBe(true);
    expect(tousForme(["h2", "meta", "faq_trop_courte"])).toBe(true);
  });

  it("faux dès qu'un code est du fond", () => {
    expect(tousForme(["h2", "chiffre_sans_source"])).toBe(false);
    expect(tousForme(["B01"])).toBe(false);
  });
});
