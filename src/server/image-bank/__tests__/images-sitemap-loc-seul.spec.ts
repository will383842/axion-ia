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
    expect(xml).toContain("<lastmod>2026-11-01T00:00:00.000Z</lastmod>");
  });
});

describe("llms.txt : banque d'images", () => {
  it("cite la licence et le créateur, sans mention de production", async () => {
    vi.resetModules();
    const { GET } = await import("@/app/llms.txt/route");
    const txt = await (await GET()).text();
    expect(txt).toContain("CC BY 4.0");
    expect(txt).toContain("Williams Jullin");
    expect(txt).toContain("/sitemaps/images-fr.xml");
    expect(txt).not.toMatch(/générée? par (l'|l’)?IA|digitalSourceType/i);
  });
});
