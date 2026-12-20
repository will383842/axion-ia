import { describe, expect, it } from "vitest";
import { FORMULES_DE_GAIN, formulesDuJour } from "../formules-de-gain";

describe("formules de gain", () => {
  it("au moins 16 formules, sans chiffre, prix, promesse ni mot creux", () => {
    expect(FORMULES_DE_GAIN.length).toBeGreaterThanOrEqual(16);
    expect(new Set(FORMULES_DE_GAIN).size).toBe(FORMULES_DE_GAIN.length);
    for (const f of FORMULES_DE_GAIN) {
      expect(f).not.toMatch(/\d/);
      expect(f).not.toContain("€");
      expect(f.toLowerCase()).not.toContain("garanti");
      expect(f).not.toMatch(/révolution|magique|disruptif/i);
    }
  });

  it("formulesDuJour est déterministe et rend n formules distinctes", () => {
    const a = formulesDuJour("Relancer les impayés", 4);
    expect(a).toEqual(formulesDuJour("Relancer les impayés", 4));
    expect(a).toHaveLength(4);
    expect(new Set(a).size).toBe(4);
    expect(formulesDuJour("x", 7)).toHaveLength(7);
    expect(new Set(formulesDuJour("x", 100)).size).toBe(FORMULES_DE_GAIN.length);
    for (const f of a) expect(FORMULES_DE_GAIN).toContain(f);
  });

  it("deux titres différents donnent en général des listes différentes", () => {
    const listes = new Set(
      Array.from({ length: 20 }, (_, i) =>
        formulesDuJour(`Titre numéro ${i} sur la saisie`).join("|"),
      ),
    );
    expect(listes.size).toBeGreaterThanOrEqual(10);
  });

  it("la formule « chiffre d'affaires qui progresse » existe et peut sortir", () => {
    const f = "un chiffre d'affaires qui progresse avec la même équipe";
    expect(FORMULES_DE_GAIN).toContain(f);
    expect(new Set(formulesDuJour("x", FORMULES_DE_GAIN.length)).has(f)).toBe(true);
  });

  it("toutes les formules sont atteignables, quelle que soit la graine", () => {
    const vues = new Set<string>();
    for (let i = 0; i < 400; i++) for (const f of formulesDuJour(`graine ${i}`, 1)) vues.add(f);
    expect(vues.size).toBe(FORMULES_DE_GAIN.length);
  });

  it("même graine = même choix", () => {
    for (let i = 0; i < 30; i++) {
      expect(formulesDuJour(`jour ${i}`, 5)).toEqual(formulesDuJour(`jour ${i}`, 5));
    }
  });
});
