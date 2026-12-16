/**
 * Tests : lecture en base du contrôle des cas (prisma simulé, aucun accès réel).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findUniqueJob, findManyJobs, findManyArticles } = vi.hoisted(() => ({
  findUniqueJob: vi.fn(),
  findManyJobs: vi.fn(),
  findManyArticles: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findUnique: findUniqueJob, findMany: findManyJobs },
    article: { findMany: findManyArticles },
  },
}));

import { casAMasquer, slugsCasNonConformes } from "../controle-cas-io";

const MAUVAIS = `<h2>Résultat</h2><p>L'entreprise a réduit son délai de 30 % en six mois.</p>`;
const vue = { generatedByJobId: "job1", body: MAUVAIS };

describe("casAMasquer", () => {
  const dbUrl = process.env.DATABASE_URL;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL = "postgresql://u:p@db.example:5432/x";
  });
  afterEach(() => {
    if (dbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = dbUrl;
  });

  it("vrai pour un cas refusé en français", async () => {
    findUniqueJob.mockResolvedValue({ contentType: "case_study_local" });
    expect(await casAMasquer(vue, "fr")).toBe(true);
  });

  it("faux hors français, sans lecture", async () => {
    expect(await casAMasquer(vue, "en")).toBe(false);
    expect(findUniqueJob).not.toHaveBeenCalled();
  });

  it("faux pour un autre type", async () => {
    findUniqueJob.mockResolvedValue({ contentType: "blog_article" });
    expect(await casAMasquer(vue, "fr")).toBe(false);
  });

  it("faux si la base échoue", async () => {
    findUniqueJob.mockRejectedValue(new Error("panne"));
    expect(await casAMasquer(vue, "fr")).toBe(false);
  });

  it("faux avec les stubs de build, sans lecture", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await casAMasquer(vue, "fr")).toBe(false);
    expect(findUniqueJob).not.toHaveBeenCalled();
  });

  it("faux sans job d'origine", async () => {
    expect(await casAMasquer({ body: MAUVAIS }, "fr")).toBe(false);
  });
});

describe("slugsCasNonConformes", () => {
  const dbUrl = process.env.DATABASE_URL;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL = "postgresql://u:p@db.example:5432/x";
  });
  afterEach(() => {
    if (dbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = dbUrl;
  });

  it("rend les slugs des cas refusés", async () => {
    findManyJobs.mockResolvedValue([{ id: "job1" }]);
    findManyArticles.mockResolvedValue([{ translations: [{ slug: "cas-a", body: MAUVAIS }] }]);
    expect([...(await slugsCasNonConformes())]).toEqual(["cas-a"]);
  });

  it("erreur de lecture : ensemble vide", async () => {
    findManyJobs.mockRejectedValue(new Error("panne"));
    expect((await slugsCasNonConformes()).size).toBe(0);
  });

  it("stubs de build : ensemble vide, sans lecture", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await slugsCasNonConformes()).size).toBe(0);
    expect(findManyJobs).not.toHaveBeenCalled();
  });
});
