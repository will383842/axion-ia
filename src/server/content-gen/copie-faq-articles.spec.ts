import { describe, expect, it } from "vitest";
import { sansCopieFaqArticles } from "./copie-faq-articles";

describe("sansCopieFaqArticles (AUD-L17a)", () => {
  it("variable absente : la copie continue", () => {
    expect(sansCopieFaqArticles({})).toBe(false);
  });

  it("valeur non reconnue : la copie continue", () => {
    for (const v of ["", "false", "1", "TRUE", "True", " true", "true ", "oui"]) {
      expect(sansCopieFaqArticles({ CONTENU_SANS_COPIE_FAQ_V1: v })).toBe(false);
    }
  });

  it("seule la chaîne exacte « true » arrête la copie", () => {
    expect(sansCopieFaqArticles({ CONTENU_SANS_COPIE_FAQ_V1: "true" })).toBe(true);
  });
});
