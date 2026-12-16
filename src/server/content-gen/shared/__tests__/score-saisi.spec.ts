import { describe, expect, it } from "vitest";
import { lireScoreSaisi } from "../score-saisi";

describe("lireScoreSaisi", () => {
  it("lit un score valide", () => {
    expect(lireScoreSaisi("75")).toBe(75);
    expect(lireScoreSaisi(" 0 ")).toBe(0);
    expect(lireScoreSaisi("100")).toBe(100);
    expect(lireScoreSaisi("82,5")).toBe(82.5);
  });
  it("refuse un champ vide (Number('') vaudrait 0 et approuverait tout)", () => {
    expect(lireScoreSaisi("")).toBeNull();
    expect(lireScoreSaisi("   ")).toBeNull();
    expect(lireScoreSaisi(null)).toBeNull();
    expect(lireScoreSaisi(undefined)).toBeNull();
  });
  it("refuse hors bornes, non numérique et fichier", () => {
    expect(lireScoreSaisi("150")).toBeNull();
    expect(lireScoreSaisi("-1")).toBeNull();
    expect(lireScoreSaisi("abc")).toBeNull();
    expect(lireScoreSaisi("Infinity")).toBeNull();
    expect(lireScoreSaisi(new File([""], "x.txt"))).toBeNull();
  });
});
