// Défaut relevé à l'écran : une panne de fournisseur s'affichait en JSON brut, en anglais.
import { describe, expect, it } from "vitest";

import { motifAffichable } from "../motif-affichable";

const BRUT = '529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}';

describe("motif d'un échec", () => {
  it("dit la panne du fournisseur en français et garde le détail", () => {
    const motif = motifAffichable(BRUT, "failed");
    expect(motif).toMatch(/^Le fournisseur d'IA n'a pas répondu/);
    expect(motif).toContain("overloaded_error");
  });

  it("laisse les autres motifs tels quels", () => {
    expect(motifAffichable("Titre déjà traité sur le site", "failed")).toBe(
      "Titre déjà traité sur le site",
    );
    expect(motifAffichable(BRUT, "needs_review")).toBe(BRUT);
  });
});
