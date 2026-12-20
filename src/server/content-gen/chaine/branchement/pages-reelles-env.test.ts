import { describe, expect, it } from "vitest";
import { hotesSiteChaine, pagesReellesActif } from "./pages-reelles-env";

const ORIGINE = ["axion-ia.com", "www.axion-ia.com"];

describe("CONTENU_PAGES_REELLES_V1 (lot 6)", () => {
  it("actif seulement si la valeur est exactement « true »", () => {
    expect(pagesReellesActif({})).toBe(false);
    expect(pagesReellesActif({ CONTENU_PAGES_REELLES_V1: "TRUE" })).toBe(false);
    expect(pagesReellesActif({ CONTENU_PAGES_REELLES_V1: "1" })).toBe(false);
    expect(pagesReellesActif({ CONTENU_PAGES_REELLES_V1: "true" })).toBe(true);
  });

  it("état éteint : hôtes d'origine, même si NEXT_PUBLIC_SITE_URL est posée", () => {
    expect(hotesSiteChaine({})).toEqual(ORIGINE);
    expect(hotesSiteChaine({ NEXT_PUBLIC_SITE_URL: "https://preprod.exemple.test" })).toEqual(
      ORIGINE,
    );
  });

  it("état actif : variable absente = hôtes d'origine ; posée = son hôte", () => {
    const actif = { CONTENU_PAGES_REELLES_V1: "true" };
    expect(hotesSiteChaine(actif)).toEqual(ORIGINE);
    expect(
      hotesSiteChaine({ ...actif, NEXT_PUBLIC_SITE_URL: "https://preprod.exemple.test" }),
    ).toEqual(["preprod.exemple.test", "www.preprod.exemple.test"]);
  });
});
