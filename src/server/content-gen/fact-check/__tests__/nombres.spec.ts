import { describe, expect, it } from "vitest";
import { nombresAbsentsDeLExtrait } from "../nombres";

const absents = (a: string, e: string, annees: number[] = []) =>
  nombresAbsentsDeLExtrait(a, e, new Set(annees)).map((n) => n.cle);

describe("nombresAbsentsDeLExtrait", () => {
  it("12 n'est pas trouvé dans 2012", () => {
    expect(absents("Il y en a 12 au total.", "Publié en 2012.")).toEqual(["12"]);
  });
  it("1 200 égale 1200", () => {
    expect(absents("On compte 1 200 sites.", "La liste donne 1200 sites.")).toEqual([]);
    expect(absents("On compte 1200 sites.", "La liste donne 1 200 sites.")).toEqual([]);
  });
  it("un pourcentage diffère d'un montant en euros", () => {
    expect(absents("La part atteint 40 %.", "Le montant atteint 40 €.")).toEqual(["40%"]);
  });
  it("l'année de publication est admise", () => {
    expect(absents("En 2025, l'usage progresse.", "L'usage progresse.")).toEqual(["2025"]);
    expect(absents("En 2025, l'usage progresse.", "L'usage progresse.", [2025])).toEqual([]);
  });
});
