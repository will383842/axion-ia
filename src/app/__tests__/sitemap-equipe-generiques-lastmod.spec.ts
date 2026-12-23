/** Pages génériques de l'équipe : `equipe.xml` et l'index des plans annoncent la même date. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  membres: vi.fn(),
  provisoires: vi.fn(),
  indexables: vi.fn(),
}));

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
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: h.membres }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  listFichesProvisoires: h.provisoires,
  generiquesIndexables: h.indexables,
}));

import { GET as index } from "@/app/sitemap-index.xml/route";
import { GET as plan } from "@/app/sitemaps/equipe.xml/route";
import { dateRevisionFondateur } from "@/lib/equipe/date-fondateur";
import { membreDepuisProvisoire } from "@/lib/equipe/depuis-provisoire";
import { REVISION_GABARIT_GENERIQUE } from "@/lib/equipe/revision-generique";

const generique = (enLigne: string) => ({
  slug: "camille-lyon",
  prenom: "Camille",
  departementCode: "69",
  ville: null,
  signeAt: new Date("2026-11-01T00:00:00Z"),
  provisoireEnLigneAt: new Date(enLigne),
});

const bloc = (xml: string, chemin: string) =>
  new RegExp(`<loc>[^<]*${chemin}</loc>\\s*<lastmod>([^<]+)</lastmod>`).exec(xml)?.[1];
const dateIndex = async () => bloc(await (await index()).text(), "/sitemaps/equipe\\.xml");
const datePage = async () => bloc(await (await plan()).text(), "/fr/equipe/camille-lyon");

// Après la révision du gabarit ET après la date du fondateur : l'horloge est figée plus tard encore.
const APRES = "2027-02-01T09:00:00.000Z";
const AVANT = "2026-10-05T09:00:00.000Z";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-01T00:00:00Z"));
  h.membres.mockReset().mockResolvedValue([]);
  h.provisoires.mockReset().mockResolvedValue([]);
  h.indexables.mockReset().mockResolvedValue(true);
});

const socle = () =>
  new Date(
    Math.max(dateRevisionFondateur().getTime(), Date.parse(REVISION_GABARIT_GENERIQUE)),
  ).toISOString();

describe("date des pages génériques", () => {
  it("mise en ligne avant la révision du gabarit : la révision, dans les deux plans", async () => {
    h.provisoires.mockResolvedValue([generique(AVANT)]);
    expect(await datePage()).toBe(REVISION_GABARIT_GENERIQUE);
    expect(await dateIndex()).toBe(socle());
    expect(membreDepuisProvisoire(generique(AVANT)).updatedAt.toISOString()).toBe(
      REVISION_GABARIT_GENERIQUE,
    );
  });

  it("mise en ligne après : sa propre date, la même dans les deux plans", async () => {
    h.provisoires.mockResolvedValue([generique(APRES)]);
    expect(await datePage()).toBe(APRES);
    expect(await dateIndex()).toBe(APRES);
  });

  it("coupe-circuit « hors de Google » : génériques ignorées", async () => {
    h.indexables.mockResolvedValue(false);
    h.provisoires.mockResolvedValue([generique(APRES)]);
    expect(await datePage()).toBeUndefined();
    expect(await dateIndex()).toBe(dateRevisionFondateur().toISOString());
  });

  it("panne de lecture des génériques : l'index reste servi, sans elles", async () => {
    h.provisoires.mockRejectedValue(new Error("panne"));
    expect((await index()).status).toBe(200);
    expect(await dateIndex()).toBe(dateRevisionFondateur().toISOString());
  });

  it("date dans le futur : ignorée par l'index", async () => {
    h.provisoires.mockResolvedValue([generique("2999-01-01T00:00:00Z")]);
    expect(await dateIndex()).toBe(dateRevisionFondateur().toISOString());
  });

  it("images-equipe.xml et le plan « pages » ne changent pas", async () => {
    const autres = async () => {
      const xml = await (await index()).text();
      return [bloc(xml, "/sitemaps/images-equipe\\.xml"), bloc(xml, "/sitemap/pages\\.xml")];
    };
    const sans = await autres();
    h.provisoires.mockResolvedValue([generique(APRES)]);
    expect(await autres()).toEqual(sans);
  });
});
