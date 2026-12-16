/**
 * P-sitemap-4 — sitemap-index.xml : un compteur conditionnel qui lève une PANNE
 * de base fait répondre tout l'index 503 no-store ; un « 0 » réussi omet le plan.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SitemapDbIndisponibleError } from "@/lib/seo/sitemap-erreur";

const m = vi.hoisted(() => ({
  kb: vi.fn(),
  sitemap: vi.fn(),
  news: vi.fn(),
  evergreen: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findFirst: vi.fn(async () => null) },
    knowledgeEntry: { findFirst: vi.fn(async () => null) },
  },
}));
vi.mock("@/server/exporters/knowledge-sitemap", () => ({
  listKnowledgeSitemapEntries: (...a: unknown[]) => m.kb(...a),
}));
vi.mock("@/app/sitemap-news.xml/route", () => ({ listRecentNewsEntries: () => m.news() }));
vi.mock("@/app/sitemap-news-evergreen.xml/route", () => ({
  listEvergreenNewsEntries: () => m.evergreen(),
}));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));

vi.mock("@/app/sitemap", async (orig) => {
  const reel = await orig<typeof import("@/app/sitemap")>();
  return {
    ...reel,
    generateSitemaps: async () => [{ id: "pages" }],
    default: (p: unknown) => m.sitemap(p),
  };
});

import { GET } from "../sitemap-index.xml/route";

const panne = (s: string) => new SitemapDbIndisponibleError(s);

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.kb.mockReset().mockResolvedValue([]);
  m.sitemap.mockReset().mockResolvedValue([]);
  m.news.mockReset().mockResolvedValue([]);
  m.evergreen.mockReset().mockResolvedValue([]);
});

describe("sitemap-index.xml · panne d'un compteur conditionnel", () => {
  const cas: Array<[string, () => void]> = [
    ["knowledge", () => m.kb.mockRejectedValue(panne("knowledge"))],
    ["blog", () => m.sitemap.mockRejectedValue(panne("blog"))],
    ["news", () => m.news.mockRejectedValue(panne("news"))],
    ["news-evergreen", () => m.evergreen.mockRejectedValue(panne("news-evergreen"))],
  ];
  it.each(cas)("%s → 503 + Retry-After + no-store pour tout l'index", async (_n, armer) => {
    armer();
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("300");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).not.toContain("<sitemap>");
  });

  it("demande le mode strict à KB et au builder blog/presse", async () => {
    await GET();
    expect(m.kb.mock.calls[0]?.[1]).toMatchObject({ strict: true });
    const ids = m.sitemap.mock.calls.map((c) => c[0] as { strict?: boolean });
    expect(ids.length).toBeGreaterThanOrEqual(2);
    for (const p of ids) expect(p.strict).toBe(true);
  });
});

describe("sitemap-index.xml · erreur ordinaire (hors panne)", () => {
  it("news en erreur de requête ordinaire → 200, ce seul plan omis", async () => {
    m.news.mockRejectedValue(new Error("bug de requête"));
    m.evergreen.mockResolvedValue([{}]);
    const res = await GET();
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).not.toContain("/sitemap-news.xml");
    expect(xml).toContain("/sitemap-news-evergreen.xml");
  });
});

describe("sitemap-index.xml · vide voulu", () => {
  it("compteurs à 0 réussis → 200, plans conditionnels omis", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("<sitemapindex");
    expect(xml).not.toContain("/sitemap-blog.xml");
    expect(xml).not.toContain("/sitemap-news.xml");
  });

  it("compteurs > 0 → plans listés", async () => {
    m.sitemap.mockResolvedValue([{ url: "https://axion-ia.com/fr/blog/x" }]);
    m.news.mockResolvedValue([{}]);
    const xml = await (await GET()).text();
    expect(xml).toContain("/sitemap-blog.xml");
    expect(xml).toContain("/sitemap-news.xml");
  });
});
