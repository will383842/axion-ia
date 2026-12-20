/**
 * F131 — alt et crédit photo du JSON-LD (blog, actualités, guides) : un seul calcul.
 */
import { describe, expect, it } from "vitest";
import { buildHowToJsonLd, buildNewsArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { champsImageJsonLd } from "../image-json-ld";

const SITE = "https://axion-ia.com";
const UNSPLASH = "https://images.unsplash.com/photo-1?w=1200";
const base = {
  titre: "Une équipe au travail dans votre PME",
  locale: "fr" as const,
  siteUrl: SITE,
  photographerName: "Jeanne Martin",
  photographerUrl: "https://unsplash.com/@jeanne",
};

describe("champsImageJsonLd", () => {
  it("photo Unsplash créditée : url, alt et crédit", () => {
    expect(champsImageJsonLd({ ...base, src: UNSPLASH, alt: "Une équipe au travail." })).toEqual({
      imageUrl: UNSPLASH,
      imageAlt: "Une équipe au travail.",
      imageCreditText: "Photo : Jeanne Martin / Unsplash",
      imageLicenseUrl: "https://unsplash.com/license",
    });
  });
  it("alt anglais ou vide : repli « Illustration : titre »", () => {
    expect(
      champsImageJsonLd({ ...base, src: UNSPLASH, alt: "a man sitting at a desk" })?.imageAlt,
    ).toBe("Illustration : Une équipe au travail dans votre PME");
    expect(champsImageJsonLd({ ...base, src: UNSPLASH, alt: null })?.imageAlt).toBe(
      "Illustration : Une équipe au travail dans votre PME",
    );
  });
  it("alt français hors sujet (F148, D4) : repli « Illustration : titre »", () => {
    expect(
      champsImageJsonLd({ ...base, src: UNSPLASH, alt: "Panneau rouge « téléphone public »" })
        ?.imageAlt,
    ).toBe("Illustration : Une équipe au travail dans votre PME");
  });
  it("Unsplash sans crédit complet : image non émise (la page ne la montre pas)", () => {
    expect(
      champsImageJsonLd({ ...base, src: UNSPLASH, alt: "x y", photographerName: null }),
    ).toBeNull();
  });
  it("image non Unsplash : jamais de crédit, même avec un ancien nom resté en base", () => {
    const r = champsImageJsonLd({
      ...base,
      src: "/images/a.jpg",
      alt: "Une équipe au travail dans un bureau.",
    });
    expect(r).toEqual({
      imageUrl: `${SITE}/images/a.jpg`,
      imageAlt: "Une équipe au travail dans un bureau.",
    });
  });
  it("pas d'image : null", () => {
    expect(champsImageJsonLd({ ...base, src: null, alt: null })).toBeNull();
  });
});

describe("branchement dans les fabriques", () => {
  const champs = champsImageJsonLd({ ...base, src: UNSPLASH, alt: "Une équipe au travail." })!;
  it("actualité : alt et crédit dans l'ImageObject, nom de la source média inchangé", () => {
    const ld = buildNewsArticleJsonLd({
      title: "t",
      description: "d",
      slug: "s",
      locale: "fr",
      publishedAt: new Date("2026-12-01"),
      updatedAt: new Date("2026-12-02"),
      sourceUrl: "https://media.example/a",
      sourceName: "Le Média",
      ...champs,
    }) as { image: Record<string, unknown>; isBasedOn: Record<string, unknown> };
    expect(ld.image).toMatchObject({
      caption: "Une équipe au travail.",
      creditText: "Photo : Jeanne Martin / Unsplash",
    });
    expect(ld.isBasedOn.publisher).toBe("Le Média");
    expect(JSON.stringify(ld.image)).not.toContain("Le Média");
  });
  it("guide HowTo : image transmise avec alt et crédit", () => {
    const ld = buildHowToJsonLd({
      name: "n",
      description: "d",
      slug: "s",
      locale: "fr",
      publishedAt: new Date("2026-12-01"),
      updatedAt: new Date("2026-12-02"),
      steps: [{ name: "a", text: "b" }],
      ...champs,
    }) as { image: Record<string, unknown> };
    expect(ld.image).toMatchObject({
      "@type": "ImageObject",
      url: UNSPLASH,
      caption: "Une équipe au travail.",
      creditText: "Photo : Jeanne Martin / Unsplash",
    });
  });
});
