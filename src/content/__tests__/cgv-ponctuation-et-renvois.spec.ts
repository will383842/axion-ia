/**
 * Garde-fous mécaniques sur le texte complet des CGV (suite de #3700) : ponctuation,
 * renvois et numéros d'articles. Ne fixe aucune décision juridique.
 */
import { describe, expect, it } from "vitest";
import { getLegal } from "@/content/legal";

const CGV = getLegal("conditions-generales");

describe.each(["fr", "en"] as const)("CGV : ponctuation et renvois (%s)", (locale) => {
  const sections = CGV[locale].sections;
  const texte = sections.map((s) => `${s.title}\n${s.body}`).join("\n");

  it("aucune espace avant un point ou une virgule", () => {
    const fautes = [...texte.matchAll(/.{0,30}\s[.,].{0,20}/g)].map((m) => m[0]);
    expect(fautes).toEqual([]);
  });

  if (locale === "fr") {
    it("49.2 n'est cité que dans l'article 49 lui-même", () => {
      expect(texte.match(/49\.2/g)?.length).toBe(1);
      expect(texte).toMatch(/(^|\n)49\.2 Personne physique/);
    });

    it("aucune « personne physique de l'article »", () => {
      expect(texte).not.toMatch(/personne physique de l['’]article/i);
    });

    it("énumération des personnes publiques et définition du Client correctes", () => {
      expect(texte).toContain(
        "personnes morales non professionnelles et des personnes publiques, dont les collectivités.",
      );
      expect(texte).toContain("personne morale non professionnelle ou une personne publique.");
    });

    it("53.5 est un numéro non utilisé et 59.4 existe", () => {
      expect(texte).toContain("\n53.5 (Numéro non utilisé.)\n");
      expect(texte).toMatch(/(^|\n)59\.4 /);
    });
  }
});
