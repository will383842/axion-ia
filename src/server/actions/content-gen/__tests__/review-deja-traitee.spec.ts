import { describe, expect, it } from "vitest";
import { ReviewAlreadyTransitionedError, estFicheDejaTraitee } from "../review-errors";

describe("estFicheDejaTraitee", () => {
  it("reconnaît les deux formes de « déjà traitée » (double clic sur l'écran de relecture)", () => {
    expect(estFicheDejaTraitee(new ReviewAlreadyTransitionedError("approved"))).toBe(true);
    expect(estFicheDejaTraitee(new Error("review_not_pending"))).toBe(true);
  });
  it("ne masque aucune autre erreur", () => {
    expect(estFicheDejaTraitee(new Error("notes_required"))).toBe(false);
    expect(estFicheDejaTraitee("review_not_pending")).toBe(false);
    expect(estFicheDejaTraitee(null)).toBe(false);
  });
});
