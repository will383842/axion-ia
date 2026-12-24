// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany: m.findMany } } }));
vi.mock("@/server/epingles/sitemap", () => ({
  lireEpinglesPourSitemap: async () => [],
  entreesEpinglesSitemap: () => [],
}));

// eslint-disable-next-line no-restricted-imports -- test d'une route
import { GET } from "@/app/sitemaps/images-fr.xml/route";
import { THEME_DES_IMAGES } from "@/content/galerie/classement";
import { vuesIndexablesDatees } from "@/lib/galerie/vues-indexables";

const TEXTE = "Une description assez longue pour être substantielle. ".repeat(12);
function ligne(slug: string, module: string, updatedAt: string) {
  const d = new Date(updatedAt);
  return {
    filePath: `/images/${slug}.webp`,
    fileHash: "abc",
    updatedAt: d,
    publishedAt: d,
    createdAt: d,
    module,
    targetCity: null,
    geoPlacename: null,
    translations: [
      {
        languageCode: "fr",
        slug,
        title: slug,
        alt: slug,
        description: TEXTE,
        aiSummary: TEXTE,
      },
    ],
  };
}

const blocs = (xml: string) => xml.split("<url>").slice(1);
const bloc = (xml: string, fin: string) => blocs(xml).find((b) => b.includes(`<loc>${fin}</loc>`));

beforeEach(() => m.findMany.mockReset());

describe("plan d'images · lastmod du hub et des vues", () => {
  it("hub et vues portent la date de leur image la plus récente ; vue vide absente", async () => {
    m.findMany.mockResolvedValue([
      ligne("axion-ia-audit-vieux", "audits", "2026-01-01T00:00:00.000Z"),
      ligne("axion-ia-audit-neuf", "audits", "2026-12-10T08:00:00.000Z"),
      ligne("axion-ia-coaching", "un-a-un", "2026-03-05T00:00:00.000Z"),
    ]);
    const xml = await (await GET()).text();
    const hub = blocs(xml).find((b) => /\/fr\/galerie<\/loc>/.test(b));
    expect(hub).toContain("<lastmod>2026-12-10T08:00:00.000Z</lastmod>");
    expect(xml).toMatch(/\?module=audits<\/loc>\s*<lastmod>2026-12-10T08:00:00.000Z<\/lastmod>/);
    expect(xml).toMatch(/\?module=un-a-un<\/loc>\s*<lastmod>2026-03-05T00:00:00.000Z<\/lastmod>/);
    // aucune image de ce module : la vue n'est pas annoncée
    expect(xml).not.toContain("?module=logo<");
    expect(xml).not.toContain("module=ville&amp;region=");
  });

  it("n'émet plus changefreq ni priority", async () => {
    m.findMany.mockResolvedValue([ligne("axion-ia-a", "audits", "2026-02-01T00:00:00.000Z")]);
    const xml = await (await GET()).text();
    expect(xml).not.toMatch(/changefreq|<priority>/);
  });

  it("base absente au build (stub) : plan valide, hub sans date inventée, aucune vue", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    try {
      const xml = await (await GET()).text();
      expect(xml).toContain("<urlset");
      expect(blocs(xml)).toHaveLength(1);
      expect(xml).not.toContain("<lastmod>");
      expect(bloc(xml, "x")).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("vuesIndexablesDatees", () => {
  it("une tâche ne prend que ses images, Grenoble date sa rubrique et sa région", () => {
    const [slug, cle] = Object.entries(THEME_DES_IMAGES)[0] as [string, string];
    const vues = vuesIndexablesDatees([
      {
        slug,
        module: "implementations",
        targetCity: null,
        geoPlacename: null,
        date: new Date("2026-05-01T00:00:00.000Z"),
      },
      {
        slug: "axion-ia-ville-grenoble",
        module: "ville",
        targetCity: "grenoble",
        geoPlacename: "Grenoble",
        date: new Date("2026-12-01T00:00:00.000Z"),
      },
    ]);
    expect(vues.map((v) => v.chemin)).toContain(`?module=implementations&theme=${cle}`);
    const lastmod = new Date("2026-12-01T00:00:00.000Z");
    expect(vues).toContainEqual({ chemin: "?module=ville", lastmod });
    expect(vues.filter((v) => v.chemin.includes("region="))).toEqual([
      { chemin: "?module=ville&region=auvergne-rhone-alpes", lastmod },
    ]);
  });
});
