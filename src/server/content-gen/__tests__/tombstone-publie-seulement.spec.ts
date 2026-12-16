/**
 * Audit pages SEO/GEO 2026-12-16 (G8) — « Ressource retirée » seulement pour un article déjà publié ;
 * un brouillon jamais publié reste un 404.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { articleTranslation: { findFirst } } }));

import { findArticleTombstone } from "../tombstone";

describe("findArticleTombstone", () => {
  beforeEach(() => findFirst.mockReset());

  it("n'interroge que les articles qui ont déjà été publiés", async () => {
    findFirst.mockResolvedValue(null);
    await findArticleTombstone("brouillon-jamais-publie");
    const where = findFirst.mock.calls[0]![0].where;
    expect(where.article.publishedAt).toEqual({ not: null });
    expect(where.article.status).toEqual({ in: ["archived", "draft"] });
  });

  it("rend null (donc 404) quand rien ne correspond", async () => {
    findFirst.mockResolvedValue(null);
    expect(await findArticleTombstone("x")).toBeNull();
  });

  it("décrit un article archivé", async () => {
    findFirst.mockResolvedValue({
      slug: "x",
      title: "T",
      article: { id: "1", isNews: false, updatedAt: new Date(0), status: "archived" },
    });
    expect(await findArticleTombstone("x")).toMatchObject({
      reason: "archived",
      status: "archived",
    });
  });
});
