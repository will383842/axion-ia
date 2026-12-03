import { describe, expect, it } from "vitest";
import { LEGAL_PAGES } from "../../../src/content/legal";
import { ANCRE_LICENCE_IMAGES, CHEMIN_LICENCE_IMAGES } from "../../../src/lib/licence-images";
import { contientPrix } from "../../../src/server/epingles/prix";

/**
 * Décision D2 : la section « Licence des images » (cible de `acquireLicensePage`) vit dans les
 * mentions légales, sous l'ancre `licence-des-images` — pas dans les CGV, qui ne disent rien des
 * images.
 */
const page = LEGAL_PAGES.find((p) => p.slug === "mentions-legales")!;

describe("section « Licence des images » des mentions légales", () => {
  it("l'ancre et la page visées par le JSON-LD sont celles du contenu", () => {
    expect(ANCRE_LICENCE_IMAGES).toBe("licence-des-images");
    expect(CHEMIN_LICENCE_IMAGES).toBe(`/fr${page.pathFr}`);
  });

  for (const langue of ["fr", "en"] as const) {
    const section = page[langue].sections.find((s) => s.anchor === ANCRE_LICENCE_IMAGES);

    it(`${langue} : la section existe, avec l'ancre explicite`, () => {
      expect(section).toBeDefined();
    });

    it(`${langue} : CC BY 4.0 pour les images maison sans personne, tous droits réservés avec Williams Jullin`, () => {
      const t = section!.body;
      expect(t).toContain("CC BY 4.0");
      expect(t).toContain("https://creativecommons.org/licenses/by/4.0/");
      expect(t).toContain("Williams Jullin");
      expect(t.toLowerCase()).toMatch(/tous droits réservés|all rights reserved/);
    });

    it(`${langue} : la section « propriété intellectuelle » renvoie à la licence des images`, () => {
      const pi = page[langue].sections.find((s) =>
        /propriété intellectuelle|intellectual property/i.test(s.title),
      )!;
      expect(pi.body).toMatch(
        /sous réserve de la section « Licence des images »|subject to the “Image licence” section/i,
      );
    });

    it(`${langue} : le tiers garde sa licence d'origine, jamais CC BY`, () => {
      const t = section!.body;
      expect(t).toContain("Unsplash");
      expect(t.toLowerCase()).toMatch(/licence d'origine|original licen[cs]e/);
    });

    it(`${langue} : demande un crédit et donne un contact pour les autres usages`, () => {
      expect(section!.body).toMatch(/cr[ée]dit|credit/i);
      expect(section!.body).toMatch(/contact/i);
    });

    it(`${langue} : ni prix ni promesse`, () => {
      expect(contientPrix(section!.body)).toBe(false);
      expect(section!.body).not.toMatch(
        /garanti|garantie|certifi|gratuit|sans frais|free of charge|guarantee/i,
      );
    });
  }
});
