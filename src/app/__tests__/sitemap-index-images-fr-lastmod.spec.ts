/** Plan d'images de la galerie : l'index lui donne la date de la dernière image, pas la date générale. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ aggregate: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findFirst: vi.fn(async () => null) },
    knowledgeEntry: { findFirst: vi.fn(async () => null) },
    imageAsset: { aggregate: m.aggregate },
  },
}));
vi.mock("@/server/exporters/knowledge-sitemap", () => ({
  listKnowledgeSitemapEntries: async () => [],
}));
vi.mock("@/app/sitemap-news.xml/route", () => ({ listRecentNewsEntries: async () => [] }));
vi.mock("@/app/sitemap-news-evergreen.xml/route", () => ({
  listEvergreenNewsEntries: async () => [],
}));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
vi.mock("@/app/sitemap", async (orig) => {
  const reel = await orig<typeof import("@/app/sitemap")>();
  return { ...reel, generateSitemaps: async () => [{ id: "pages" }], default: async () => [] };
});

import { GET } from "../sitemap-index.xml/route";

const dateDe = (xml: string, chemin: string) =>
  new RegExp(`<loc>[^<]*${chemin}</loc>\\s*<lastmod>([^<]+)</lastmod>`).exec(xml)?.[1];

beforeEach(() => {
  m.aggregate.mockReset();
});

describe("sitemap-index.xml · plan images-fr", () => {
  it("porte la date de la dernière image", async () => {
    m.aggregate.mockResolvedValue({ _max: { updatedAt: new Date("2026-12-10T08:00:00.000Z") } });
    const xml = await (await GET()).text();
    expect(dateDe(xml, "/sitemaps/images-fr.xml")).toBe("2026-12-10T08:00:00.000Z");
  });

  it("base absente ou en erreur : plan toujours listé, date générale conservée", async () => {
    m.aggregate.mockImplementation(() => {
      throw new Error("table absente");
    });
    const xml = await (await GET()).text();
    const d = dateDe(xml, "/sitemaps/images-fr.xml");
    expect(d).toBeDefined();
    expect(d).not.toBe("2026-12-10T08:00:00.000Z");
  });
});
