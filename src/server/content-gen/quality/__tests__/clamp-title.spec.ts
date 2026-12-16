import { describe, it, expect } from "vitest";
import { clampTitle } from "../article-quality";

describe("clampTitle — la fin distinctive (ville) survit à la coupe", () => {
  const villes = ["Lyon", "Saint-Étienne", "Aix-en-Provence", "Montpellier"];
  const base = "Automatiser la gestion des devis et factures de votre PME grâce à l'IA";

  it("un titre court reste intact", () => {
    expect(clampTitle("Former ses équipes à l'IA à Lyon", 49)).toBe(
      "Former ses équipes à l'IA à Lyon",
    );
  });

  it.each([49, 60])("garde la ville et reste ≤ %i car. (titres distincts par ville)", (max) => {
    const sorties = villes.map((v) => clampTitle(`${base} à ${v}`, max));
    for (const [i, s] of sorties.entries()) {
      expect(s.length).toBeLessThanOrEqual(max);
      expect(s.endsWith(villes[i]!)).toBe(true);
    }
    expect(new Set(sorties).size).toBe(villes.length);
  });

  it("ne laisse pas de mot-outil pendant avant la ville", () => {
    const s = clampTitle(
      "Comment réussir la transformation numérique de votre entreprise à Lyon",
      49,
    );
    expect(s).toMatch(/Lyon$/u);
    expect(s).not.toMatch(/\s(de|du|des|la|le|les|et|pour|en|un|une)\s+à\s+Lyon$/iu);
    expect(s.length).toBeLessThanOrEqual(49);
  });

  it("garde aussi une fin après séparateur (— ou :)", () => {
    const s = clampTitle(
      "Optimiser le recrutement de vos équipes commerciales avec l'IA — Nantes",
      49,
    );
    expect(s.endsWith("Nantes")).toBe(true);
    expect(s.length).toBeLessThanOrEqual(49);
  });

  it("sans fin distinctive : ancien comportement (coupe sur limite de mot)", () => {
    const s = clampTitle(
      "Automatiser la gestion des devis et factures de votre PME grâce à l'IA générative",
      49,
    );
    expect(s.length).toBeLessThanOrEqual(49);
    expect(s).not.toMatch(/[\s:—–,;.-]$/u);
  });
});
