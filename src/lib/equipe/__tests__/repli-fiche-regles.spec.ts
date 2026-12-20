import { describe, expect, it } from "vitest";

import { CIBLE_REPLI, cibleContactActif, slugBienForme } from "../repli-fiche-regles";

describe("règles du renvoi d'une fiche", () => {
  it("cibles exactes", () => {
    expect(CIBLE_REPLI).toBe("/fr/contact?depuis=relais-equipe#formulaire");
    expect(cibleContactActif("marie-lyon")).toBe("/fr/contact?depuis=equipe-marie-lyon#formulaire");
  });

  it("plus de distinction définitif / temporaire : un seul code", async () => {
    const regles = await import("../repli-fiche-regles");
    expect("natureRepli" in regles).toBe(false);
    expect("RETRAITS_DEFINITIFS" in regles).toBe(false);
  });

  it("forme du slug", () => {
    expect(slugBienForme("marie-lyon")).toBe(true);
    expect(slugBienForme("Marie")).toBe(false);
    expect(slugBienForme("")).toBe(false);
    expect(slugBienForme("a".repeat(121))).toBe(false);
  });
});
