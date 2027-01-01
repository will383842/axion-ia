import { describe, expect, it } from "vitest";

import { altIllustrationParCategorie, imagesJsonLdIllustration } from "../illustration-article";

const CATEGORIES = [
  undefined,
  null,
  "ia-entreprise",
  "reglementation",
  "formation",
  "inconnue-xyz",
];

describe("audit M2 : alt de l'illustration d'article", () => {
  it.each(CATEGORIES)("alt français descriptif de 30 à 125 signes (%s)", (cat) => {
    const alt = altIllustrationParCategorie(cat);
    expect(alt.length).toBeGreaterThanOrEqual(30);
    expect(alt.length).toBeLessThanOrEqual(125);
    expect(alt).not.toMatch(/\bthe\b|\bphoto of\b|unsplash/i);
    expect(alt).toMatch(/illustration/i);
  });
});

describe("audit M4 : JSON-LD image de l'illustration", () => {
  it.each(CATEGORIES)("trois formats, URL absolues, crédit et licence (%s)", (cat) => {
    const images = imagesJsonLdIllustration(cat, "https://axion-ia.com", 2026);
    expect(images).toHaveLength(3);
    const ratios = images.map((i) => Number(i["width"]) / Number(i["height"]));
    expect(ratios.map((r) => r.toFixed(2)).sort()).toEqual(["1.00", "1.33", "1.78"]);
    for (const i of images) {
      expect(String(i["url"])).toMatch(/^https:\/\/axion-ia\.com\//);
      expect(String(i["url"])).not.toMatch(/unsplash/i);
      expect(Number(i["width"]) * Number(i["height"])).toBeGreaterThan(50_000);
      expect(i["creditText"]).toBeTruthy();
      expect(i["copyrightNotice"]).toBeTruthy();
      expect(i["creator"]).toEqual({
        "@type": "Organization",
        "@id": "https://axion-ia.com/#organization",
        name: "Axion-IA.com",
      });
      expect(String(i["license"])).toMatch(/^https:\/\//);
    }
  });
});
