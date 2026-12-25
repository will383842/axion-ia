import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/knowledge/readers", () => ({
  findArticleBySlug: vi.fn(),
  listPublishedArticles: vi.fn(),
}));
vi.mock("@/content/transversal", () => ({ BLOG_POSTS: [], getBlogPost: vi.fn(() => null) }));
vi.mock("@/content/blog", () => ({ resolveTier: vi.fn(() => "tier-2-noindex-follow") }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentCitation: { findMany: vi.fn(async () => []) },
    article: { findUnique: vi.fn(async () => null) },
    articleTranslation: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
  },
}));

import { listPublishedArticles } from "@/lib/knowledge/readers";
import { loadAdjacentArticles } from "@/server/content-gen/blog/loader";

const ligne = (slug: string, jour: string) => ({
  id: slug,
  slug,
  title: `Titre ${slug}`,
  excerpt: "e",
  publishedAt: new Date(jour),
  readingTime: 5,
  author: { slug: "manon", name: "Manon" },
  category: { slug: "ia", name: "IA" },
  indexationTier: "tier_1_indexable",
  featuredImage: `https://images.unsplash.com/${slug}`,
  featuredImageAlt: `Alt ${slug}`,
});

describe("loadAdjacentArticles : vignettes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("porte image, alt et catégorie quand la vue les a, sans requête de plus", async () => {
    vi.mocked(listPublishedArticles).mockResolvedValue([
      ligne("recent", "2026-12-03"),
      ligne("milieu", "2026-12-02"),
      ligne("ancien", "2026-12-01"),
    ] as never);
    const r = await loadAdjacentArticles("milieu", "fr", "ia");
    expect(r.prev?.title).toBe("Titre ancien");
    expect(r.prev?.image).toContain("ancien");
    expect(r.prev?.imageAlt).toBe("Alt ancien");
    expect(r.prev?.categorySlug).toBe("ia");
    expect(r.next?.title).toBe("Titre recent");
    expect(r.prev?.href).toContain("/blog/ancien");
    expect(listPublishedArticles).toHaveBeenCalledTimes(1);
  });

  it("article introuvable : aucun voisin", async () => {
    vi.mocked(listPublishedArticles).mockResolvedValue([] as never);
    expect(await loadAdjacentArticles("x", "fr", null)).toEqual({ prev: null, next: null });
  });
});
