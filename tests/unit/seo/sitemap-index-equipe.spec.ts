// C3 : l'index des plans du site liste toujours images-equipe.xml (Williams y figure même sans membre publié) ;
// le bloc « pages » suit la fiche la plus récemment modifiée, sans jamais aller dans le futur.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ membres: [] as unknown[], casse: false }));

vi.mock("@/app/sitemap", () => ({
  default: async () => [],
  generateSitemaps: async () => [{ id: "pages" }],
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
vi.mock("@/lib/equipe/collaborateurs", () => ({
  listPublishedMembers: async () => {
    if (h.casse) throw new Error("base indisponible");
    return h.membres;
  },
}));

// eslint-disable-next-line no-restricted-imports
import { GET } from "@/app/sitemap-index.xml/route";

const J = "1a2b3c4d" + "e".repeat(24);
const fiche = (slug: string, updatedAt: Date) => ({
  slug,
  category: "apporteur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle fait connaître Axion-IA.com aux dirigeants du Rhône.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
  citySlug: "lyon",
  afficherVille: true,
  departmentCode: "69",
  locationLabel: "Lyon",
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${J}/256`,
  photoUrl1024: `/api/equipe/photo/${J}/1024`,
  photoAlt: null,
  photoConsentAt: new Date("2026-10-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-10-02"),
  updatedAt,
});

beforeEach(() => {
  h.membres = [];
  h.casse = false;
});

describe("sitemap-index.xml et les images de l'équipe", () => {
  it("0 fiche indexable → images-equipe.xml quand même listé (portrait de Williams)", async () => {
    expect(await (await GET()).text()).toContain("/sitemaps/images-equipe.xml");
  });

  it("lecture en échec → toujours listé, l'index reste servi", async () => {
    h.casse = true;
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("/sitemaps/images-equipe.xml");
  });

  it("≥ 1 fiche indexable → listé, <lastmod> = fiche la plus récente", async () => {
    h.membres = [
      fiche("camille-lyon", new Date("2026-11-05T09:00:00Z")),
      fiche("claire-lyon", new Date("2026-12-01T09:00:00Z")),
    ];
    const xml = await (await GET()).text();
    expect(xml).toMatch(
      /<loc>[^<]*\/sitemaps\/images-equipe\.xml<\/loc>\s*<lastmod>2026-12-01T09:00:00\.000Z<\/lastmod>/,
    );
  });

  it("bloc « pages » : lastmod = le plus récent entre l'éditorial et la fiche ; jamais dans le futur", async () => {
    h.membres = [fiche("camille-lyon", new Date("2026-11-05T09:00:00Z"))];
    let xml = await (await GET()).text();
    expect(xml).toMatch(
      /<loc>[^<]*\/sitemap\/pages\.xml<\/loc>\s*<lastmod>2026-11-05T09:00:00\.000Z<\/lastmod>/,
    );
    h.membres = [fiche("camille-lyon", new Date("2999-01-01T00:00:00Z"))];
    xml = await (await GET()).text();
    expect(xml).not.toContain("2999-");
  });
});
