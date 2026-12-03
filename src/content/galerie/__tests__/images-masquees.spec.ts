/**
 * G9-10e — images cachées de Google et des IA (défauts graves) : noindex, hors du
 * plan du site d'images, hors de llms.txt. La liste est explicite et motivée.
 */
import { existsSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany } } }));

import { IMAGES_MASQUEES, imageEstMasquee } from "@/content/galerie/images-masquees";
import { RENOMMAGES_SLUG } from "@/lib/galerie/redirections-g9-3";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";

const LONG = "x".repeat(100);
const HORS_VILLE = { module: null, targetCity: null, geoPlacename: null };
const MOTIFS = ["promesse-garantie", "chiffres-sans-source", "marque-tiers", "image-coupee"];

describe("liste des images masquées", () => {
  it("chaque entrée porte un motif connu et un détail, sans doublon", () => {
    const slugs = IMAGES_MASQUEES.map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const i of IMAGES_MASQUEES) {
      expect(MOTIFS).toContain(i.motif);
      expect(i.detail.length).toBeGreaterThan(5);
      expect(i.slug).toMatch(/^axion-ia-[a-z0-9-]+$/);
    }
  });

  it("chaque slug désigne une image du dépôt (directement ou par son ancien nom)", () => {
    const ancien = new Map(Object.entries(RENOMMAGES_SLUG).map(([old, neu]) => [neu, old]));
    for (const { slug } of IMAGES_MASQUEES) {
      const candidats = [slug, ancien.get(slug)].filter((s): s is string => Boolean(s));
      const existe = candidats.some((s) => existsSync(path.join("public/images", `${s}.webp`)));
      expect(existe, slug).toBe(true);
    }
  });

  it("un slug renommé par G9-3 est masqué sous ses deux noms", () => {
    for (const [ancien, nouveau] of Object.entries(RENOMMAGES_SLUG)) {
      expect(imageEstMasquee(ancien), ancien).toBe(imageEstMasquee(nouveau));
    }
  });

  it("un slug général ne suffit pas : une image saine n'est pas masquée", () => {
    expect(
      imageEstMasquee("axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie"),
    ).toBe(false);
    expect(imageEstMasquee(null)).toBe(false);
    expect(imageEstMasquee(undefined)).toBe(false);
  });
});

describe("isGalleryPageIndexable", () => {
  const masque = IMAGES_MASQUEES[0]!.slug;
  it("image masquée : non indexable même enrichie, en FR", () => {
    expect(isGalleryPageIndexable("fr", { slug: masque, description: LONG }, HORS_VILLE)).toBe(
      false,
    );
  });
  it("même fiche enrichie, slug non listé : indexable", () => {
    expect(
      isGalleryPageIndexable("fr", { slug: "autre-image", description: LONG }, HORS_VILLE),
    ).toBe(true);
  });
});

describe("images-fr.xml", () => {
  beforeEach(() => {
    vi.resetModules();
    findMany.mockReset();
    delete process.env["DATABASE_URL"];
  });

  const ligne = (slug: string) => ({
    filePath: `/img/${slug}.jpg`,
    ...HORS_VILLE,
    licenseUrl: null,
    updatedAt: new Date("2026-11-01"),
    publishedAt: new Date("2026-11-01"),
    createdAt: new Date("2026-11-01"),
    translations: [
      {
        languageCode: "fr",
        slug,
        title: slug,
        alt: slug,
        caption: null,
        description: LONG,
        aiSummary: null,
      },
    ],
  });

  it("n'annonce pas une image masquée, annonce les autres", async () => {
    findMany.mockResolvedValue([ligne(IMAGES_MASQUEES[0]!.slug), ligne("image-saine")]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).not.toContain(`/galerie/${IMAGES_MASQUEES[0]!.slug}`);
    expect(xml).toContain("/galerie/image-saine");
  });
});
