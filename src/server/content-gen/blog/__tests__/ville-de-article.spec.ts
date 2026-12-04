import { describe, expect, it } from "vitest";
import { villeDeLArticle } from "../ville-de-article";

describe("villeDeLArticle — la ville dont parle réellement l'article", () => {
  it("ne prend pas la première ville citée dans le corps quand le titre en nomme une autre", () => {
    expect(
      villeDeLArticle({
        slug: "ia-pour-les-pme-de-lyon",
        title: "L'IA pour les PME de Lyon",
        mentionedCities: ["paris", "lyon"],
      }),
    ).toBe("lyon");
  });

  it("lit la ville dans le titre même si mentionedCities est vide", () => {
    expect(
      villeDeLArticle({
        slug: "x",
        title: "Automatiser sa compta à Bordeaux",
        mentionedCities: [],
      }),
    ).toBe("bordeaux");
  });

  it("se rabat sur le slug quand le titre n'en nomme aucune et que le champ la corrobore", () => {
    expect(
      villeDeLArticle({
        slug: "guide-ia-toulouse-artisans",
        title: "Guide IA pour les artisans",
        mentionedCities: ["paris", "toulouse"],
      }),
    ).toBe("toulouse");
  });

  it("n'utilise pas le slug seul sans corroboration (mot courant : nice)", () => {
    expect(
      villeDeLArticle({ slug: "une-nice-idee", title: "Une idée simple", mentionedCities: [] }),
    ).toBeNull();
  });

  it("aucun lien quand le titre nomme plusieurs villes", () => {
    expect(
      villeDeLArticle({
        slug: "paris-lyon",
        title: "Comparatif IA : Paris ou Lyon",
        mentionedCities: ["paris", "lyon"],
      }),
    ).toBeNull();
  });

  it("aucun lien quand seul mentionedCities parle d'une ville", () => {
    expect(
      villeDeLArticle({
        slug: "ia-generale",
        title: "L'IA en entreprise",
        mentionedCities: ["paris"],
      }),
    ).toBeNull();
  });
});
