// @vitest-environment node
// Garde SEO R2 : les flux répondent, sont bien formés et ne listent que des pages ouvertes.
// Les flux avis (pages-eteintes-hors-google.spec.ts) et FAQ (faq/feed.xml/*.spec.ts) ont
// leurs propres tests. Données inventées.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  articles: vi.fn(),
  fiches: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { article: { findMany: h.articles }, knowledgeEntry: { findMany: h.fiches } },
}));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://exemple.invalid" }));
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => new Set(["cas-masque"]),
}));

const HIER = new Date("2026-01-02T00:00:00Z");
const contexte = { params: Promise.resolve({ locale: "fr" }) };
const requete = (chemin: string) => new Request(`https://exemple.invalid/fr/${chemin}`);
const liens = (xml: string) =>
  [...xml.matchAll(/<item>[\s\S]*?<link>(.*?)<\/link>/g)].map((m) => m[1]);

function rssBienForme(xml: string) {
  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(xml).toMatch(/<rss version="2.0"[\s\S]*<channel>[\s\S]*<\/channel>\s*<\/rss>\s*$/);
  // Aucune esperluette nue.
  expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#)/);
}

const article = (slug: string) => ({
  publishedAt: HIER,
  templateVariant: null,
  newsCategory: null,
  author: null,
  translations: [{ slug, title: "Titre & <essai>", excerpt: "Résumé & essai" }],
});

const fiche = (type: string, slug: string) => ({
  id: slug,
  type,
  publishedAt: HIER,
  updatedAt: HIER,
  translations: [
    { locale: "fr", slug, title: `Titre & ${slug}`, excerpt: "Résumé", updatedAt: HIER },
  ],
});

// Une fiche par famille d'adresses : seule la dernière mène à une page ouverte.
const FICHES = [
  fiche("case_study", "un-cas"),
  fiche("guide", "un-guide"),
  fiche("article", "un-article"),
  fiche("faq", "une-question"),
  fiche("glossary_term", "un-terme"),
  fiche("tool_review", "une-fiche"),
];
const OUVERTE = "https://exemple.invalid/fr/connaissances/une-fiche";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://essai:essai@localhost:5432/essai");
  h.articles.mockReset().mockResolvedValue([]);
  h.fiches.mockReset().mockResolvedValue(FICHES);
});

describe("flux blog et actualités", () => {
  it("blog : publiés seulement, étude de cas masquée absente", async () => {
    h.articles.mockResolvedValue([article("un-article"), article("cas-masque")]);
    const { GET } = await import("../[locale]/blog/feed.xml/route");
    const r = await GET(requete("blog/feed.xml"), contexte);
    expect(r.status).toBe(200);
    const xml = await r.text();
    rssBienForme(xml);
    expect(liens(xml)).toEqual(["https://exemple.invalid/fr/blog/un-article"]);
    expect(h.articles.mock.calls[0]?.[0].where).toMatchObject({ status: "published" });
  });

  it("actualités : publiées et indexables seulement", async () => {
    h.articles.mockResolvedValue([article("une-actu")]);
    const { GET } = await import("../[locale]/actualites/feed.xml/route");
    const r = await GET(requete("actualites/feed.xml"), contexte);
    expect(r.status).toBe(200);
    const xml = await r.text();
    rssBienForme(xml);
    expect(liens(xml)).toEqual(["https://exemple.invalid/fr/actualites/une-actu"]);
    expect(h.articles.mock.calls[0]?.[0].where).toEqual({
      status: "published",
      isNews: true,
      indexationTier: "tier_1_indexable",
    });
  });
});

describe("flux des cas concrets", () => {
  it("404 tant que la famille est éteinte", async () => {
    const { GET } = await import("../[locale]/cas-concrets/feed.xml/route");
    const r = await GET(requete("cas-concrets/feed.xml"), contexte);
    expect(r.status).toBe(404);
  });
});

describe("flux ressources (RSS et JSON)", () => {
  it("la base n'est interrogée que sur les fiches réellement en ligne", async () => {
    const { GET } = await import("../[locale]/ressources/feed.xml/route");
    await GET(requete("ressources/feed.xml"), contexte);
    const where = h.fiches.mock.calls[0]?.[0].where;
    expect(where).toMatchObject({ status: "published", audience: "public" });
    expect(where.publishedAt.lte).toBeInstanceOf(Date);
    expect(JSON.stringify(where)).not.toContain("deprecated");
  });

  it("RSS : aucune page fermée ni couverte par un autre flux", async () => {
    const { GET } = await import("../[locale]/ressources/feed.xml/route");
    const r = await GET(requete("ressources/feed.xml"), contexte);
    expect(r.status).toBe(200);
    const xml = await r.text();
    rssBienForme(xml);
    expect(liens(xml)).toEqual([OUVERTE]);
  });

  it("JSON Feed : mêmes adresses", async () => {
    const { GET } = await import("../[locale]/ressources/feed.json/route");
    const r = await GET(requete("ressources/feed.json"), contexte);
    expect(r.status).toBe(200);
    const flux = (await r.json()) as { version: string; items: Array<{ url: string }> };
    expect(flux.version).toBe("https://jsonfeed.org/version/1.1");
    expect(flux.items.map((i) => i.url)).toEqual([OUVERTE]);
  });
});

describe("plan de la base de connaissances", () => {
  it("n'annonce pas de cas concret tant que la famille est éteinte", async () => {
    const { listKnowledgeSitemapEntries } = await import("@/server/exporters/knowledge-sitemap");
    h.fiches.mockResolvedValue([fiche("case_study", "un-cas"), fiche("tool_review", "une-fiche")]);
    const entrees = await listKnowledgeSitemapEntries();
    expect(entrees.map((e) => e.url)).toEqual([OUVERTE]);
  });
});
