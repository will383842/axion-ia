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

  it("« … à Lyon : le guide » garde la ville, titres distincts par ville", () => {
    const t = (v: string) =>
      clampTitle(`Automatiser la saisie des factures fournisseurs à ${v} : le guide`, 49);
    const [lyon, nantes] = [t("Lyon"), t("Nantes")];
    expect(lyon).toMatch(/à Lyon$/u);
    expect(nantes).toMatch(/à Nantes$/u);
    expect(lyon).not.toBe(nantes);
    expect(lyon.length).toBeLessThanOrEqual(49);
  });

  it("garde la ville avant un séparateur « — » et n'altère pas « : » ni « | » sans lieu", () => {
    const s = clampTitle(
      "IA et comptabilité : automatiser la saisie des factures fournisseurs à Lyon — Guide",
      49,
    );
    expect(s).toMatch(/à Lyon$/u);
    const g = clampTitle(
      "Comment l'IA transforme la relation client des cabinets comptables : le guide complet",
      49,
    );
    expect(g).not.toContain(" — ");
    expect(g.length).toBeLessThanOrEqual(49);
    const p = clampTitle(
      "Automatiser la prospection commerciale B2B avec l'IA pour les PME | Axion-IA.com",
      49,
    );
    expect(p).not.toContain(" — ");
  });
});
