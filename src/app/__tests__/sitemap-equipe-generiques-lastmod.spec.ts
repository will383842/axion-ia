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
import { GET as images } from "@/app/sitemaps/images-equipe.xml/route";
import { dateRevisionFondateur } from "@/lib/equipe/date-fondateur";
import { membreDepuisProvisoire } from "@/lib/equipe/depuis-provisoire";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import { REVISION_GABARIT_GENERIQUE } from "@/lib/equipe/revision-generique";

const generique = (enLigne: string) => ({
  slug: "camille-lyon",
  prenom: "Camille",
  departementCode: "69",
  ville: null,
  accord: "n" as const,
  signeAt: new Date("2026-11-01T00:00:00Z"),
  provisoireEnLigneAt: new Date(enLigne),
});

// Fiche publiée (complète), à côté de la page générique.
const publiee = (modifiee: string): MembrePublic => ({
  slug: "sacha",
  category: "developpeur",
  firstName: "Sacha",
  organizationName: null,
  jobTitle: "Développeuse",
  headline: "Elle construit des outils pour les TPE.",
  bioMd: null,
  skills: [],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  afficherVille: true,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "avatar",
  photoUrl256: null,
  photoUrl1024: null,
  photoAlt: null,
  photoConsentAt: null,
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01T00:00:00Z"),
  updatedAt: new Date(modifiee),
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

  it("date dans le futur : ignorée par l'index, et pas de lastmod dans equipe.xml", async () => {
    h.provisoires.mockResolvedValue([generique("2999-01-01T00:00:00Z")]);
    h.membres.mockResolvedValue([publiee("2999-01-01T00:00:00Z")]);
    expect(await dateIndex()).toBe(dateRevisionFondateur().toISOString());
    const xml = await (await plan()).text();
    expect(xml).toContain("/fr/equipe/camille-lyon</loc>");
    expect(xml).toContain("/fr/equipe/sacha</loc>");
    expect(xml).not.toContain("2999-");
    expect(bloc(xml, "/fr/equipe/camille-lyon")).toBeUndefined();
    expect(bloc(xml, "/fr/equipe/sacha")).toBeUndefined();
  });

  it("fiche publiée et page générique ensemble : chacune sa date, l'index prend la plus récente", async () => {
    h.membres.mockResolvedValue([publiee("2027-01-15T08:00:00Z")]);
    h.provisoires.mockResolvedValue([generique(AVANT)]);
    const xml = await (await plan()).text();
    expect(bloc(xml, "/fr/equipe/sacha")).toBe("2027-01-15T08:00:00.000Z");
    // Écrite en dur : la fusion de la PR 4402.
    expect(bloc(xml, "/fr/equipe/camille-lyon")).toBe("2026-12-22T05:01:45.000Z");
    expect(await dateIndex()).toBe("2027-01-15T08:00:00.000Z");

    // Et l'inverse : la page générique est la plus récente.
    h.provisoires.mockResolvedValue([generique(APRES)]);
    expect(await dateIndex()).toBe("2027-02-01T09:00:00.000Z");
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

describe("plan des images de l'équipe", () => {
  it("sans fiche avec photo : l'index annonce la date du fondateur, comme le plan", async () => {
    const attendue = dateRevisionFondateur().toISOString();
    expect(bloc(await (await images()).text(), "/fr/equipe/williams")).toBe(attendue);
    expect(bloc(await (await index()).text(), "/sitemaps/images-equipe\\.xml")).toBe(attendue);
  });
});
