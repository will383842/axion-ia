// L'index des plans du site liste sitemap-cas-concrets.xml seulement si la clé « cas-concrets » est allumée ET
// qu'au moins un cas est publié : c'est par ce plan que les pages de cas publiées entrent au plan du site.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ allume: false, entrees: [] as unknown[], casse: false }));

vi.mock("@/app/sitemap", () => ({
  default: async () => [],
  generateSitemaps: async () => [],
  buildExcludeSlugsByType: () => ({}),
  editorialLastmodForSitemapId: () => new Date("2026-06-08T00:00:00Z"),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findFirst: async () => null },
    knowledgeEntry: { findFirst: async () => null },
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
vi.mock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => h.allume }));
vi.mock("@/lib/cas-concrets/plan", () => ({
  planCasConcrets: () => {
    if (h.casse) throw new Error("Vagues de cas concrets invalides");
    return h.entrees;
  },
}));
vi.mock("@/lib/cas-concrets/publication", () => ({
  dateDernierePublication: () => "2027-01-12",
  casPublies: () => [],
  datesDuCas: () => ({ publication: "2027-01-12", modification: "2027-01-12" }),
}));
vi.mock("@/lib/cas-concrets/etat-effectif", () => ({
  etatEffectifOuPlancher: async () => ({ allume: h.allume, vagues: [] }),
}));

// eslint-disable-next-line no-restricted-imports
import { GET } from "@/app/sitemap-index.xml/route";

beforeEach(() => {
  h.allume = false;
  h.entrees = [];
  h.casse = false;
});

describe("sitemap-index.xml et les cas concrets", () => {
  it("clé éteinte → sitemap-cas-concrets.xml NON listé, même avec des entrées", async () => {
    h.entrees = [{ loc: "https://axion-ia.com/fr/cas-concrets", lastmod: "2027-01-12" }];
    expect(await (await GET()).text()).not.toContain("/sitemap-cas-concrets.xml");
  });

  it("clé allumée, aucun cas publié → NON listé (la route répond 404)", async () => {
    h.allume = true;
    expect(await (await GET()).text()).not.toContain("/sitemap-cas-concrets.xml");
  });

  it("clé allumée, au moins un cas publié → listé, <lastmod> = dernière vague publiée", async () => {
    h.allume = true;
    h.entrees = [
      { loc: "https://axion-ia.com/fr/cas-concrets", lastmod: "2027-01-12" },
      { loc: "https://axion-ia.com/fr/cas-concrets/a", lastmod: "2027-01-12" },
    ];
    const xml = await (await GET()).text();
    expect(xml).toMatch(
      /<loc>[^<]*\/sitemap-cas-concrets\.xml<\/loc>\s*<lastmod>2027-01-12T00:00:00\.000Z<\/lastmod>/,
    );
  });

  it("une configuration de vagues invalide n'abat pas l'index : le plan est omis", async () => {
    h.allume = true;
    h.casse = true;
    const reponse = await GET();
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).not.toContain("/sitemap-cas-concrets.xml");
  });
});
