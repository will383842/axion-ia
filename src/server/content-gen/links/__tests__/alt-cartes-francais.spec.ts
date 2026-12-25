import { beforeEach, describe, expect, it, vi } from "vitest";

const { articles, traductions } = vi.hoisted(() => ({ articles: vi.fn(), traductions: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { article: { findMany: articles }, articleTranslation: { findMany: traductions } },
}));
vi.mock("@/lib/knowledge/feature-flag", () => ({ isKbBackendUnifiedFor: () => false }));
vi.mock("@/content/transversal", () => ({ BLOG_POSTS: [] }));
vi.mock("@/content/blog", () => ({ resolveTier: () => "tier-2-noindex-follow" }));

import { listPublishedArticles } from "@/lib/knowledge/readers";
import { findRelatedArticles } from "../related-articles";

const PHOTO = "https://images.unsplash.com/x.jpg";

/** F118 : les miniatures de cartes ne servent jamais le texte anglais du fournisseur. */
describe("cartes d'articles : texte d'image en français", () => {
  beforeEach(() => vi.clearAllMocks());

  const article = (alt: string | null) => ({
    id: "a1",
    publishedAt: new Date("2026-01-01"),
    readingTime: 5,
    author: null,
    category: null,
    indexationTier: "tier_1_indexable",
    featuredImage: PHOTO,
    featuredImageAltFr: alt,
    featuredImageAltEn: "robot hand",
    translations: [{ slug: "mon-article", title: "Mon article", excerpt: "x", updatedAt: null }],
  });

  it.each([
    ["robot hand", "Illustration : Mon article"],
    ["Réunion d'équipe", "Réunion d'équipe"],
    [null, null],
  ])("liste du blog : « %s » donne « %s »", async (alt, attendu) => {
    articles.mockResolvedValue([article(alt)]);
    const [carte] = await listPublishedArticles("fr");
    expect(carte?.featuredImageAlt).toBe(attendu);
  });

  it.each([
    ["robot hand", "Illustration : Mon article"],
    ["Réunion d'équipe", "Réunion d'équipe"],
  ])("articles liés : « %s » donne « %s »", async (alt, attendu) => {
    traductions.mockResolvedValue([
      {
        slug: "mon-article",
        title: "Mon article",
        excerpt: "x",
        article: {
          isNews: false,
          readingTime: 5,
          publishedAt: new Date("2026-01-01"),
          featuredImage: PHOTO,
          featuredImageAltFr: alt,
          category: null,
        },
      },
    ]);
    const [carte] = await findRelatedArticles({
      currentSlug: "autre",
      locale: "fr",
      articleTypes: ["blog", "guides", "news"],
    });
    expect(carte?.imageAlt).toBe(attendu);
  });
});
