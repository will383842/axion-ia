import { describe, expect, it } from "vitest";
import { libelleAuteur } from "../auteur";

describe("libelleAuteur", () => {
  it("un seul point, que l'initiale soit stockée avec ou sans point", () => {
    expect(libelleAuteur("Test5", "F.")).toBe("Test5 F.");
    expect(libelleAuteur("Test5", "F")).toBe("Test5 F.");
  });
  it("prénom ou initiale absents", () => {
    expect(libelleAuteur(null, "F.")).toBe("— F.");
    expect(libelleAuteur("Ana", null)).toBe("Ana");
    expect(libelleAuteur(null, null)).toBe("—");
  });
});
