/**
 * S2-1 — le plan du site d'images suit la règle d'indexation de la page galerie.
 * Une image sans enrichissement (page `noindex`) n'est pas annoncée ; une image
 * enrichie l'est. La page et le plan du site importent le MÊME prédicat.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany } } }));

import {
  hasSubstantiveContent,
  isGalleryPageIndexable,
  slugVilleImage,
  villeImageIndexable,
} from "@/server/image-bank/indexabilite";

const LONG = "x".repeat(100);
const HORS_VILLE = { module: null, targetCity: null, geoPlacename: null };
const deVille = (targetCity: string | null, geoPlacename: string | null = null) => ({
  module: "ville",
  targetCity,
  geoPlacename,
});

function image(
  slug: string,
  extra: { description?: string | null; aiSummary?: string | null },
  ville: { module: string | null; targetCity: string | null; geoPlacename: string | null } = {
    module: null,
    targetCity: null,
    geoPlacename: null,
  },
) {
  return {
    filePath: `/img/${slug}.jpg`,
    ...ville,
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
        description: extra.description ?? null,
        aiSummary: extra.aiSummary ?? null,
      },
    ],
  };
}

describe("prédicat partagé", () => {
  it("seuil à 100 caractères, description OU résumé IA", () => {
    expect(hasSubstantiveContent({ description: "x".repeat(99) })).toBe(false);
    expect(hasSubstantiveContent({ description: LONG })).toBe(true);
    expect(hasSubstantiveContent({ aiSummary: LONG })).toBe(true);
    expect(hasSubstantiveContent({ description: `  ${"x".repeat(98)}  ` })).toBe(false);
  });
  it("seul le FR est indexable", () => {
    expect(isGalleryPageIndexable("fr", { description: LONG }, HORS_VILLE)).toBe(true);
    expect(isGalleryPageIndexable("en", { description: LONG }, HORS_VILLE)).toBe(false);
  });
});

describe("images de ville : indexées seulement si la page de la ville l'est", () => {
  const indexable = (img: Parameters<typeof villeImageIndexable>[0]) =>
    isGalleryPageIndexable("fr", { description: LONG }, img);

  it("slug de ville : virgule, accents, espaces ; null si vide", () => {
    expect(slugVilleImage(deVille(null, "Lyon, France"))).toBe("lyon");
    expect(slugVilleImage(deVille("Saint-Étienne", "Paris"))).toBe("saint-etienne");
    expect(slugVilleImage(deVille(" Le Havre "))).toBe("le-havre");
    expect(slugVilleImage(deVille(null))).toBeNull();
    expect(slugVilleImage(deVille(" , France"))).toBeNull();
  });

  it("ville hors liste : non indexable", () => {
    expect(indexable(deVille("Saint-Marcellin"))).toBe(false);
    expect(indexable(deVille(null))).toBe(false);
  });

  it("ville de la liste : indexable", () => {
    expect(indexable(deVille(null, "Lyon, France"))).toBe(true);
    for (const ville of ["Saint-Étienne", "Nîmes", "Le Havre", "Grenoble"]) {
      expect(indexable(deVille(ville)), ville).toBe(true);
    }
  });

  it("un autre module n'est pas concerné ; l'anglais reste exclu", () => {
    expect(indexable({ module: "audits", targetCity: "Cannes", geoPlacename: null })).toBe(true);
    expect(isGalleryPageIndexable("en", { description: LONG }, deVille("Lyon"))).toBe(false);
  });
});

describe("images-fr.xml", () => {
  beforeEach(() => {
    vi.resetModules();
    findMany.mockReset();
    delete process.env["DATABASE_URL"];
  });

  it("n'annonce pas une image non enrichie, annonce une image enrichie", async () => {
    findMany.mockResolvedValue([
      image("image-vide", {}),
      image("image-enrichie", { description: LONG }),
      image("image-resume-ia", { aiSummary: LONG }),
    ]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/galerie/image-vide");
    expect(xml).toContain("/galerie/image-enrichie");
    expect(xml).toContain("/galerie/image-resume-ia");
  });

  it("image de ville : seule celle d'une ville indexée est annoncée", async () => {
    findMany.mockResolvedValue([
      image("image-saint-marcellin", { description: LONG }, deVille("Saint-Marcellin")),
      image("image-lyon", { description: LONG }, deVille("Lyon")),
    ]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/galerie/image-saint-marcellin");
    expect(xml).toContain("/galerie/image-lyon");
  });

  it("la requête sélectionne description et aiSummary", async () => {
    findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    await GET();
    const arg = findMany.mock.calls[0]?.[0];
    expect(arg.include.translations.select.description).toBe(true);
    expect(arg.include.translations.select.aiSummary).toBe(true);
  });
});

describe("la page et les plans du site importent le même prédicat", () => {
  const src = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
  for (const f of [
    "src/app/[locale]/galerie/[slug]/page.tsx",
    "src/app/sitemaps/images-fr.xml/route.ts",
    "src/app/sitemaps/images-en.xml/route.ts",
  ]) {
    it(f, () => {
      const s = src(f);
      expect(s).toContain('from "@/server/image-bank/indexabilite"');
      expect(s).toContain("isGalleryPageIndexable(");
      expect(s).not.toMatch(/function hasSubstantiveContent/);
    });
  }
});
