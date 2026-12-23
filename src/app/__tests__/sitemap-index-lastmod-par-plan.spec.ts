/** P-sitemap-3 : chaque plan de l'index porte la date réelle de ses adresses, jamais une date inventée. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  sitemap: vi.fn(),
  carrieres: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findFirst: vi.fn(async () => null) },
    knowledgeEntry: { findFirst: vi.fn(async () => null) },
  },
}));
vi.mock("@/server/exporters/knowledge-sitemap", () => ({
  listKnowledgeSitemapEntries: async () => [],
}));
vi.mock("@/app/sitemap-news.xml/route", () => ({ listRecentNewsEntries: async () => [] }));
vi.mock("@/app/sitemap-news-evergreen.xml/route", () => ({
  listEvergreenNewsEntries: async () => [],
}));
vi.mock("@/app/sitemap-carrieres.xml/route", () => ({ GET: () => m.carrieres() }));
vi.mock("@/app/sitemap-avis.xml/route", () => ({
  GET: async () => new Response("", { status: 503 }),
}));
vi.mock("@/app/sitemap-recrutement.xml/route", () => ({
  GET: async () => new Response("<urlset></urlset>"),
}));
vi.mock("@/app/sitemap-images-blog.xml/route", () => ({
  GET: async () => new Response("<urlset></urlset>"),
}));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
vi.mock("@/app/sitemap", async (orig) => {
  const reel = await orig<typeof import("@/app/sitemap")>();
  return {
    ...reel,
    generateSitemaps: async () => [{ id: "pages" }],
    default: (p: { id: Promise<string> }) => m.sitemap(p),
  };
});

import { DELAI_DATE_PLAN_MS } from "../sitemap-index.xml/dates";
import { GET } from "../sitemap-index.xml/route";

const dateDe = (xml: string, chemin: string) =>
  new RegExp(`<loc>[^<]*${chemin}</loc>\\s*<lastmod>([^<]+)</lastmod>`).exec(xml)?.[1];

beforeEach(() => {
  m.sitemap.mockReset().mockImplementation(async (p: { id: Promise<string> }) => {
    const id = await p.id;
    if (id !== "pages") return [];
    return [
      { url: "a", lastModified: new Date("2026-12-01T00:00:00.000Z") },
      { url: "b", lastModified: "2026-12-12T09:00:00.000Z" },
      { url: "c", lastModified: new Date("2999-01-01T00:00:00.000Z") },
    ];
  });
  m.carrieres
    .mockReset()
    .mockResolvedValue(
      new Response(
        "<urlset><url><lastmod>2026-11-03T10:00:00.000Z</lastmod></url>" +
          "<url><lastmod>2026-12-05T10:00:00.000Z</lastmod></url></urlset>",
      ),
    );
});

describe("sitemap-index.xml · date réelle par plan", () => {
  it("plan généré : la plus récente de ses adresses, jamais dans le futur", async () => {
    const xml = await (await GET()).text();
    expect(dateDe(xml, "/sitemap/pages.xml")).toBe("2026-12-12T09:00:00.000Z");
  });

  it("plan des carrières : la plus récente des dates qu'il publie", async () => {
    const xml = await (await GET()).text();
    expect(dateDe(xml, "/sitemap-carrieres.xml")).toBe("2026-12-05T10:00:00.000Z");
  });

  it("plan sans aucune date : listé sans <lastmod> (pas de date inventée)", async () => {
    const xml = await (await GET()).text();
    expect(xml).toContain("/sitemap-images-services.xml</loc>\n  </sitemap>");
  });

  it("plan illisible : toujours listé, date générale", async () => {
    m.carrieres.mockRejectedValue(new Error("boum"));
    const xml = await (await GET()).text();
    expect(dateDe(xml, "/sitemap-carrieres.xml")).toBeDefined();
  });

  it("plan qui ne répond pas : l'index part après le délai, avec la date générale", async () => {
    vi.useFakeTimers();
    try {
      const jamais = () => new Promise<never>(() => undefined);
      m.carrieres.mockImplementation(jamais);
      m.sitemap.mockImplementation(async (p: { id: Promise<string> }) =>
        (await p.id) === "pages" ? jamais() : [],
      );
      const reponse = GET();
      await vi.advanceTimersByTimeAsync(3 * DELAI_DATE_PLAN_MS);
      const xml = await (await reponse).text();
      expect(dateDe(xml, "/sitemap-carrieres.xml")).toBeDefined();
      expect(dateDe(xml, "/sitemap/pages.xml")).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  }, 10_000);
});
