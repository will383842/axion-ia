/** Rejeu gratuit : brouillon, doutes, notes ; un contrôle non rejoué n'est jamais « sans doute ». */
import { describe, expect, it } from "vitest";

import { ligneBrouillon } from "../../../../scripts/contenu/essai-chaine-souple";

const r = { bloquants: [], doutes: [], avertissements: ["a"], nonRejoue: [] };

describe("ligne de brouillon du rejeu", () => {
  it("sans doute et tout rejoué", () => {
    expect(ligneBrouillon(r)).toBe(
      "Sorti en brouillon : oui · doutes : 0 · notes : 1 · sans aucun doute : oui",
    );
  });

  it("un contrôle non rejoué interdit « sans aucun doute »", () => {
    expect(ligneBrouillon({ ...r, nonRejoue: ["expert"] })).toContain(
      "sans aucun doute : non (1 contrôle(s) non rejoué(s))",
    );
  });

  it("les motifs bloquants comptent comme des doutes", () => {
    expect(ligneBrouillon({ ...r, bloquants: ["x"], doutes: ["y"] })).toContain("doutes : 2");
  });
});
