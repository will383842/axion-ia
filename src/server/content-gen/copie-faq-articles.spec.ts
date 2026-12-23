import { describe, expect, it } from "vitest";
import { copieFaqArticlesActive } from "./copie-faq-articles";

describe("copieFaqArticlesActive (AUD-L17a)", () => {
  it("variable absente : la copie est arrêtée", () => {
    expect(copieFaqArticlesActive({})).toBe(false);
  });

  it("seule la chaîne exacte « true » rétablit la copie", () => {
    expect(copieFaqArticlesActive({ CONTENU_COPIE_FAQ_ARTICLES: "true" })).toBe(true);
    for (const v of ["", "1", "TRUE", "True", " true", "true ", "oui", "false"]) {
      expect(copieFaqArticlesActive({ CONTENU_COPIE_FAQ_ARTICLES: v })).toBe(false);
    }
  });
});
