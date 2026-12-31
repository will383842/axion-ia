/** REFONTE-514 — aucune « proposition » annoncée à un formateur interne. */
import { describe, expect, it } from "vitest";
import { etatSansProposition, propositionDue } from "./etat-proposition-mission";

describe("sans ligne de mission", () => {
  it.each(["dirigeant", "salarie"] as const)("%s : accord non demandé, pas de bouton", (s) => {
    expect(etatSansProposition(s)).toBe("accord non demandé : formateur interne.");
    expect(propositionDue(s)).toBe(false);
  });

  it("sous-traitant : rien ne change", () => {
    expect(etatSansProposition("sous_traitant")).toContain("aucune proposition envoyée");
    expect(propositionDue("sous_traitant")).toBe(true);
  });

  it("formateur introuvable : comme avant", () => {
    expect(etatSansProposition(undefined)).toContain("aucune proposition envoyée");
    expect(propositionDue(undefined)).toBe(true);
  });
});
