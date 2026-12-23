import { beforeEach, describe, expect, it, vi } from "vitest";

const { jobsMock, articlesMock } = vi.hoisted(() => ({
  jobsMock: vi.fn(),
  articlesMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: jobsMock },
    article: { findMany: articlesMock },
  },
}));

import { rechercherParVersionGuide } from "../recherche-par-version-guide";

const MAINTENANT = new Date("2026-12-23T00:00:00Z");

describe("recherche des contenus par version du guide", () => {
  beforeEach(() => {
    jobsMock.mockReset().mockResolvedValue([{ id: "job-1", contentType: "blog_article" }]);
    articlesMock.mockReset().mockResolvedValue([
      {
        id: "art-1",
        status: "published",
        createdAt: MAINTENANT,
        generatedByJobId: "job-1",
        translations: [
          { locale: "en", title: "Title", slug: "slug-en" },
          { locale: "fr", title: "Titre", slug: "slug-fr" },
        ],
      },
    ]);
  });

  it("filtre les jobs par version sur 90 jours et rend les lignes sans le corps", async () => {
    const r = await rechercherParVersionGuide({
      version: "v2.0-0123abcd",
      maintenant: MAINTENANT,
    });
    expect(jobsMock.mock.calls[0]![0].where).toEqual({
      outputJsonRaw: { path: ["guideConviction", "version"], equals: "v2.0-0123abcd" },
      createdAt: { gte: new Date("2026-09-24T00:00:00Z") },
    });
    const requete = articlesMock.mock.calls[0]![0];
    expect(requete.where).toEqual({ generatedByJobId: { in: ["job-1"] } });
    expect(JSON.stringify(requete.select)).not.toContain("body");
    expect(r.lignes).toEqual([
      {
        id: "art-1",
        type: "blog_article",
        statut: "published",
        date: MAINTENANT,
        titre: "Titre",
        slug: "slug-fr",
      },
    ]);
    expect(r).toMatchObject({ page: 1, limite: 100, jours: 90, suite: false });
  });

  it("plafonne à 100 lignes, pagine et signale la suite", async () => {
    const ligne = {
      status: "draft",
      createdAt: MAINTENANT,
      generatedByJobId: "job-1",
      translations: [],
    };
    articlesMock.mockResolvedValue(
      Array.from({ length: 101 }, (_, i) => ({ ...ligne, id: `a${i}` })),
    );
    const r = await rechercherParVersionGuide({ version: "v2.0-0123abcd", page: 3, limite: 5000 });
    expect(articlesMock.mock.calls[0]![0]).toMatchObject({ skip: 200, take: 101 });
    expect(r.lignes).toHaveLength(100);
    expect(r).toMatchObject({ page: 3, limite: 100, suite: true });
  });

  it("aucun job : rend une liste vide sans lire les articles", async () => {
    jobsMock.mockResolvedValue([]);
    const r = await rechercherParVersionGuide({ version: "v2.0-0123abcd" });
    expect(r.lignes).toEqual([]);
    expect(articlesMock).not.toHaveBeenCalled();
  });
});
