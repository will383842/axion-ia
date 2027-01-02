// @vitest-environment node
import { describe, expect, it } from "vitest";

import { corpsRecherche } from "../../format";
import { FAMILLES_METIERS, nafDuMetier } from "../metiers";
import { TAILLES, tranchesDeLaTaille } from "../tailles";

describe("tailles", () => {
  it.each([
    ["tres-petite", ["NN", "00", "01", "02", "03"]],
    ["petite", ["11", "12"]],
    ["moyenne", ["21", "22", "31"]],
    ["grande", ["32", "41", "42", "51", "52", "53"]],
    ["toutes", []],
  ])("%s", (taille, codes) => expect(tranchesDeLaTaille(taille)).toEqual(codes));

  it("quatre choix ; aucune tranche dans deux tailles ; valeur inconnue ou héritée refusée", () => {
    expect(Object.keys(TAILLES)).toEqual(["tres-petite", "petite", "moyenne", "grande"]);
    const codes: string[] = Object.values(TAILLES).flat();
    expect(new Set(codes).size).toBe(codes.length);
    for (const faux of ["", "TPE", "constructor", "__proto__", "01"])
      expect(tranchesDeLaTaille(faux)).toBeNull();
  });
});

describe("métiers", () => {
  const codes = Object.values(FAMILLES_METIERS).flat();

  it("sept familles, de 1 à 20 codes chacune", () => {
    expect(Object.keys(FAMILLES_METIERS)).toEqual([
      "artisans",
      "commerces",
      "restaurants",
      "garages",
      "cabinets",
      "industrie",
      "associations",
    ]);
    for (const liste of Object.values(FAMILLES_METIERS)) {
      expect(liste.length).toBeGreaterThan(0);
      expect(liste.length).toBeLessThanOrEqual(20);
    }
  });

  it("aucun doublon, aucun code dans deux familles, écriture NAF rév. 2 avec le point", () => {
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(c).toMatch(/^[0-9]{2}\.[0-9]{2}[A-Z]$/);
  });

  it("chaque famille passe la validation de la demande", () => {
    for (const liste of Object.values(FAMILLES_METIERS))
      expect(corpsRecherche({ naf: [...liste] }).ok).toBe(true);
  });

  it("valeur inconnue ou héritée refusée", () => {
    for (const faux of ["", "artisan", "toString", "__proto__", "43.21A"])
      expect(nafDuMetier(faux)).toBeNull();
    expect(nafDuMetier("garages")).toContain("45.20A");
  });
});
