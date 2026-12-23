/**
 * G9-5 — le plan du site d'images ne garde que `<image:loc>` (les balises
 * title, caption, geo_location et license sont dépréciées par Google), et
 * `llms.txt` présente la banque d'images de façon factuelle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany } } }));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

const LONG = "x".repeat(150);

function image(slug: string) {
  return {
    filePath: `/img/${slug}.jpg`,
    fileHash: "abcdef1234567890",
    updatedAt: new Date("2026-11-01"),
    publishedAt: new Date("2026-11-01"),
    createdAt: new Date("2026-11-01"),
    translations: [
      {
        languageCode: "fr",
        slug,
        title: `Titre ${slug}`,
        alt: `Alt ${slug}`,
        description: LONG,
        aiSummary: null,
      },
    ],
  };
}

describe("images-fr.xml : image:loc seul", () => {
  beforeEach(() => {
    vi.resetModules();
    findMany.mockReset();
    delete process.env["DATABASE_URL"];
  });

  it("aucune balise dépréciée, une image:loc par image", async () => {
    findMany.mockResolvedValue([image("a"), image("b"), image("c")]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).not.toContain("<image:title>");
    expect(xml).not.toContain("<image:caption>");
    expect(xml).not.toContain("<image:geo_location>");
    expect(xml).not.toContain("<image:license>");
    expect(xml.match(/<image:image>/g)).toHaveLength(3);
    expect(xml.match(/<image:loc>/g)).toHaveLength(3);
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    for (const slug of ["a", "b", "c"]) {
      expect(xml).toContain(
        `<image:loc>https://axion-ia.com/img/${slug}.jpg?v=abcdef123456</image:loc>`,
      );
    }
    expect(xml).toContain("<lastmod>2026-11-01T00:00:00.000Z</lastmod>");
  });

  it("un logo officiel y est listé sans aucune licence libre, comme sa fiche", async () => {
    const slug = "axion-ia-logo-officiel-pilule-fond-clair-bandeau-documents-ecrans";
    findMany.mockResolvedValue([
      { ...image(slug), module: "logo", licenseType: "all-rights-reserved-press" },
    ]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).toContain(`/img/${slug}.jpg`);
    expect(xml).not.toMatch(/image:license|creativecommons|CC BY/i);
  });
});

describe("images-en.xml : EN désactivé", () => {
  it("rend un plan vide mais valide, sans lire la base", async () => {
    vi.resetModules();
    findMany.mockReset();
    delete process.env["EN_LOCALE_ENABLED"];
    const { GET } = await import("@/app/sitemaps/images-en.xml/route");
    const xml = await (await GET()).text();
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).not.toContain("<image:loc>");
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("llms.txt : banque d'images", () => {
  it("cite la licence et la société, sans mention de production", async () => {
    vi.resetModules();
    const { GET } = await import("@/app/llms.txt/route");
    const txt = await (await GET()).text();
    expect(txt).toContain("CC BY 4.0");
    expect(txt).toContain("Attribution : « Axion-IA.com, CC BY 4.0 »");
    expect(txt).toContain("/sitemaps/images-fr.xml");
    expect(txt).not.toMatch(/générée? par (l'|l’)?IA|digitalSourceType/i);
    // Délai explicite : la route est chargée à froid (~20 s dans un bac à sable),
    // au-delà des 5 s par défaut de vitest. L'assertion reste inchangée.
  }, 60_000);
});
