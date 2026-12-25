/**
 * P-sitemap-5 — les plans d'images du blog et de la galerie se découpent au-delà de 1 000 lignes,
 * derrière `SEO_PLANS_DECOUPAGE_ENABLED` (éteint : comportement inchangé).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ articles: [] as unknown[], images: [] as unknown[] }));

interface Args {
  skip?: number;
  take?: number;
  orderBy?: unknown;
}
const tranche = (liste: unknown[], a: Args) => {
  const desc = JSON.stringify(a.orderBy ?? "").includes('"desc"');
  const ordre = desc ? [...liste].reverse() : liste;
  return ordre.slice(a.skip ?? 0, a.take === undefined ? undefined : (a.skip ?? 0) + a.take);
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findMany: vi.fn(async (a: Args) => tranche(m.articles, a)),
      count: vi.fn(async () => m.articles.length),
      findFirst: vi.fn(async () => null),
    },
    articleTranslation: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    imageAsset: {
      findMany: vi.fn(async (a: Args) => tranche(m.images, a)),
      aggregate: vi.fn(async () => ({ _max: { updatedAt: null } })),
    },
    knowledgeEntry: { findFirst: vi.fn(async () => null) },
  },
}));
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => new Set<string>(),
}));
vi.mock("@/server/epingles/sitemap", () => ({
  lireEpinglesPourSitemap: async () => [],
  entreesEpinglesSitemap: () => [],
}));
vi.mock("@/server/image-bank/indexabilite", () => ({
  isGalleryPageIndexable: () => true,
  slugCanoniqueJumelle: async () => null,
}));

import { numeroDePage, nombreDePages } from "@/lib/seo/sitemap-decoupage";

const date = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 60_000);
const articles = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    category: null,
    featuredImage: null,
    featuredImageAltFr: null,
    featuredImagePhotographerName: null,
    featuredImagePhotographerUrl: null,
    publishedAt: date(i),
    templateVariant: null,
    translations: [{ slug: `article-${i}`, title: "t", updatedAt: date(i) }],
  }));

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]!);

beforeEach(() => {
  m.articles = articles(2345);
  m.images = [];
});
afterEach(() => vi.unstubAllEnvs());

describe("découpage : fonctions pures", () => {
  it("2 345 lignes → 3 pages ; 0 → 1 page", () => {
    expect(nombreDePages(2345)).toBe(3);
    expect(nombreDePages(1000)).toBe(1);
    expect(nombreDePages(1001)).toBe(2);
    expect(nombreDePages(0)).toBe(1);
  });

  it("seuls `2.xml`, `3.xml`… désignent une page", () => {
    expect(numeroDePage("2.xml")).toBe(2);
    expect(numeroDePage("12.xml")).toBe(12);
    for (const x of ["1.xml", "0.xml", "02.xml", "2", "a.xml", "2.xml.bak", "-2.xml"])
      expect(numeroDePage(x), x).toBeNull();
  });
});

describe("plan d'images du blog", () => {
  const charger = async () => ({
    un: (await import("../sitemap-images-blog.xml/route")).GET,
    suite: (await import("../sitemaps/images-blog/[fichier]/route")).GET,
  });
  const page = async (n: number) => {
    const { un, suite } = await charger();
    return n === 1
      ? un()
      : suite(new Request("https://x.test"), {
          params: Promise.resolve({ fichier: `${n}.xml` }),
        });
  };

  it("allumé : 1 000, 1 000, 345 ; aucune adresse en double ; ordre stable ; page 4 → 404", async () => {
    vi.stubEnv("SEO_PLANS_DECOUPAGE_ENABLED", "true");
    const pages = [1, 2, 3];
    const lues = await Promise.all(pages.map(async (n) => locs(await (await page(n)).text())));
    expect(lues.map((l) => l.length)).toEqual([1000, 1000, 345]);
    expect(new Set(lues.flat()).size).toBe(2345);
    // Les plus anciens d'abord : une nouveauté ne fait sauter aucune adresse d'une page à l'autre.
    expect(lues[0]![0]).toContain("article-0");
    expect(locs(await (await page(2)).text())).toEqual(lues[1]);
    expect((await page(4)).status).toBe(404);
  });

  it("éteint : page 1 comme avant (1 000 plus récents), page 2 → 404", async () => {
    const un = locs(await (await page(1)).text());
    expect(un).toHaveLength(1000);
    expect(un[0]).toContain("article-2344");
    expect((await page(2)).status).toBe(404);
  });
});

describe("plan d'images de la galerie", () => {
  const images = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      filePath: `/galerie/i-${i}.jpg`,
      fileHash: null,
      updatedAt: date(i),
      publishedAt: date(i),
      createdAt: date(i),
      module: null,
      targetCity: null,
      geoPlacename: null,
      translations: [
        {
          languageCode: "fr",
          slug: `image-${i}`,
          title: "t",
          alt: "a",
          description: null,
          aiSummary: null,
        },
      ],
    }));
  const fiches = (xml: string) => locs(xml).filter((l) => /\/image-\d+$/.test(l));
  const suite = async (n: number) =>
    (await import("../sitemaps/images-fr/[fichier]/route")).GET(new Request("https://x.test"), {
      params: Promise.resolve({ fichier: `${n}.xml` }),
    });

  it("allumé : 1 200 images → 1 000 puis 200, le hub seulement en page 1", async () => {
    vi.stubEnv("SEO_PLANS_DECOUPAGE_ENABLED", "true");
    m.images = images(1200);
    const un = await (await (await import("../sitemaps/images-fr.xml/route")).GET()).text();
    const deux = await (await suite(2)).text();
    expect(fiches(un)).toHaveLength(1000);
    expect(fiches(deux)).toHaveLength(200);
    expect(new Set([...fiches(un), ...fiches(deux)]).size).toBe(1200);
    expect(un).toContain("/fr/galerie</loc>");
    expect(deux).not.toContain("/fr/galerie</loc>");
    expect((await suite(3)).status).toBe(404);
  });

  it("éteint : page 2 → 404", async () => {
    m.images = images(1200);
    expect((await suite(2)).status).toBe(404);
  });
});

describe("index des plans", { timeout: 60_000 }, () => {
  const index = async () => {
    vi.doMock("@/server/exporters/knowledge-sitemap", () => ({
      listKnowledgeSitemapEntries: async () => [],
    }));
    vi.doMock("@/app/sitemap-news.xml/route", () => ({ listRecentNewsEntries: async () => [] }));
    vi.doMock("@/app/sitemap-news-evergreen.xml/route", () => ({
      listEvergreenNewsEntries: async () => [],
    }));
    vi.doMock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
    vi.doMock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
    vi.doMock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
    vi.doMock("@/app/sitemap", async (orig) => {
      const reel = await orig<typeof import("@/app/sitemap")>();
      return { ...reel, generateSitemaps: async () => [{ id: "pages" }], default: async () => [] };
    });
    return (await (await import("../sitemap-index.xml/route")).GET()).text();
  };

  it("allumé : liste les pages 2 et 3 du plan d'images du blog, après la page 1", async () => {
    vi.stubEnv("SEO_PLANS_DECOUPAGE_ENABLED", "true");
    const chemins = locs(await index()).map((l) => new URL(l).pathname);
    const i = chemins.indexOf("/sitemap-images-blog.xml");
    expect(chemins.slice(i + 1, i + 3)).toEqual([
      "/sitemaps/images-blog/2.xml",
      "/sitemaps/images-blog/3.xml",
    ]);
    expect(chemins.filter((c) => c.startsWith("/sitemaps/images-fr/"))).toEqual([]);
  });

  it("éteint : aucune page de découpage", async () => {
    expect(await index()).not.toMatch(/sitemaps\/images-(blog|fr)\//);
  });
});

describe("mesure des plafonds (P-sitemap-1) : un plan découpé n'est pas « tronqué »", () => {
  it("page 1 pleine : alerte sans découpage, aucune alerte quand l'index liste la page 2", async () => {
    const { evaluer, estDecoupe } = await import("@/server/seo-pilotage/plans-du-site/mesure");
    const plein = { urls: 1000, octets: 10, imagesMax: 1 };
    const chemin = "/sitemap-images-blog.xml";
    expect(estDecoupe(chemin, new Set(["/sitemaps/images-blog/2.xml"]))).toBe(true);
    expect(estDecoupe("/sitemaps/images-fr.xml", new Set(["/sitemaps/images-fr/2.xml"]))).toBe(
      true,
    );
    expect(estDecoupe(chemin, new Set([chemin]))).toBe(false);
    expect(evaluer(plein, chemin).palier).toBe("urgent");
    expect(evaluer(plein, chemin, true).palier).toBe("ok");
  });
});
