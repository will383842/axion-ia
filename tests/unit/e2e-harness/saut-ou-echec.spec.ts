import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { enCi, motifDeSautHorsCi } from "../../e2e/fixtures/saut-ou-echec";
import { baseLocaleDeTest } from "../../e2e/fixtures/visibilite-donnees";

describe("un parcours impossible : saut en local, échec en CI", () => {
  it("hors CI, le motif est rendu (le parcours se saute)", () => {
    expect(motifDeSautHorsCi("pas de build", {})).toBe("pas de build");
    expect(motifDeSautHorsCi("pas de build", { CI: "false" })).toBe("pas de build");
    expect(motifDeSautHorsCi("pas de build", { CI: "0" })).toBe("pas de build");
  });

  it("en CI, il lève au lieu de sauter", () => {
    expect(enCi({ CI: "true" })).toBe(true);
    expect(() => motifDeSautHorsCi("pas de build", { CI: "true" })).toThrow(/pas de build/);
    expect(() => motifDeSautHorsCi("pas de build", { CI: "1" })).toThrow();
  });

  it("la spec Visibilité passe ses deux motifs de saut par cette garde", () => {
    const t = readFileSync("tests/e2e/visibilite-console.spec.ts", "utf8");
    expect(t).toMatch(/motifDeSaut = motifDeSautHorsCi\(\s*"Le décor/);
    expect(t).toMatch(/motifDeSaut = motifDeSautHorsCi\(\s*"Ni serveur allumé/);
  });
});

describe("garde de base de test (visibilité)", () => {
  it("accepte la base d'e2e de Gate B, refuse une base de développement dont le nom contient « test »", () => {
    expect(baseLocaleDeTest("postgresql://u:p@localhost:5432/axion_ia_e2e")).toBe(true);
    expect(baseLocaleDeTest("postgresql://u:p@127.0.0.1:5432/axion_ia_test")).toBe(true);
    expect(baseLocaleDeTest("postgresql://u:p@localhost:5432/latest")).toBe(false);
    expect(baseLocaleDeTest("postgresql://u:p@localhost:5432/contest_prod")).toBe(false);
    expect(baseLocaleDeTest("postgresql://u:p@db.example.com:5432/axion_ia_e2e")).toBe(false);
  });
});
