/** Feuille de la fiche (gabarit v4) : jetons seulement, animations coupées par prefers-reduced-motion. */
import { describe, expect, it } from "vitest";
import { CSS_FICHE_V4 } from "../fiche-v4-css";
import { SPRITE_FICHE_SVG } from "../sprite-fiche";

describe("fiche-v4-css", () => {
  it("aucune couleur hex en dur, ni dans la feuille ni dans le sprite", () => {
    expect(CSS_FICHE_V4).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(SPRITE_FICHE_SVG).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
  it("le bandeau défilant ne tourne que sans prefers-reduced-motion", () => {
    expect(CSS_FICHE_V4).toMatch(
      /@media\(prefers-reduced-motion:no-preference\)\{[^@]*\.piste\{[^}]*animation:defile/,
    );
    expect(CSS_FICHE_V4.indexOf("animation:defile")).toBeGreaterThan(
      CSS_FICHE_V4.indexOf("@media(prefers-reduced-motion:no-preference)"),
    );
  });
  it("palettes « elle » et « lui » portées par data-palette", () => {
    expect(CSS_FICHE_V4).toContain('[data-fiche][data-palette="collaboratrice"] .fv4');
    expect(CSS_FICHE_V4).toContain("--color-pep-prune");
    expect(CSS_FICHE_V4).toContain("--color-pep-vert");
  });
});
