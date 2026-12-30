// Défaut relevé à l'écran : une panne de fournisseur s'affichait en JSON brut, en anglais.
import { describe, expect, it } from "vitest";

import { motifAffichable, motifCourt } from "../motif-affichable";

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

describe("ce qui n'est pas une panne ne s'annonce pas comme telle", () => {
  it.each([
    '400 {"type":"error","error":{"message":"credit balance is too low"}}',
    '401 {"type":"error","error":{"type":"authentication_error"}}',
    "connect ECONNREFUSED 127.0.0.1:5432",
    "fetch failed",
  ])("%s reste tel quel", (brut) => {
    expect(motifAffichable(brut, "failed")).toBe(brut);
  });

  it("ne dit plus que l'article n'est pas écrit (il peut l'être)", () => {
    expect(motifAffichable(BRUT, "failed")).not.toContain("pas écrit");
  });

  it("la liste a une phrase courte en français", () => {
    expect(motifCourt(BRUT, "failed")).toBe("Fournisseur d'IA : panne ou surcharge");
    expect(motifCourt('401 {"type":"error"}', "failed")).toBe("Fournisseur d'IA : demande refusée");
    expect(motifCourt("connect ECONNREFUSED", "failed")).toBe("Connexion impossible à un service");
    expect(motifCourt("Titre déjà traité", "failed")).toBeNull();
  });
});
