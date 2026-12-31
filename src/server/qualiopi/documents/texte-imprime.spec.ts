import { describe, expect, it } from "vitest";

import { sansFleche, titreModuleImprime } from "./texte-imprime";

describe("titreModuleImprime", () => {
  it.each([
    ["Matin — Module 1 : le cadre commun", "Le cadre commun"],
    ["Après-midi — Module 3 : Travailler sur ses documents", "Travailler sur ses documents"],
    ["Module 2 — Annonces et descriptifs", "Annonces et descriptifs"],
    ["Les modules complémentaires", "Les modules complémentaires"],
  ])("%s", (entree, attendu) => {
    expect(titreModuleImprime(entree)).toBe(attendu);
  });
});

describe("sansFleche", () => {
  it("remplace le signe absent des polices", () => {
    expect(sansFleche("note télégraphique → note propre")).toBe(
      "note télégraphique, puis note propre",
    );
    expect(sansFleche("20 min→5 min")).toBe("20 min, puis 5 min");
    expect(sansFleche("sans flèche")).toBe("sans flèche");
  });
});
