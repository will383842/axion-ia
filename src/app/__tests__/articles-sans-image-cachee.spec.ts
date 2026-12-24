/**
 * Chaque point de lecture d'un article : une image cachée de la banque vaut « pas d'image ».
 * Une image non cachée passe inchangée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ image: "", og: null as string | null }));

vi.mock("@/lib/prisma", () => {
  const article = () => ({
    id: "a1",
    status: "published",
    isNews: false,
    templateVariant: "guide-pilier",
    indexationTier: "tier_1_indexable",
    featuredImage: bd.image,
    featuredImageAltFr: "Texte de la photo",
    publishedAt: new Date("2026-10-01"),
    createdAt: new Date("2026-10-01"),
    mentionedCities: [],
    category: { id: "c", slug: "blog-audits-ia", nameFr: "Audits", nameEn: "Audits" },
  });
  const traduction = () => ({
    slug: "guide-essai",
    locale: "fr",
    title: "Guide d'essai",
    excerpt: "",
    body: "<p>Texte</p>",
    bodyText: "Texte",
    updatedAt: new Date("2026-11-01"),
    ogImage: bd.og,
  });
  const lignes = async () => [{ ...article(), translations: [traduction()] }];
  const uneTraduction = async () => ({ ...traduction(), article: article() });
  const traductions = async () => [await uneTraduction()];
  return {
    prisma: {
      article: { findMany: vi.fn(lignes), findFirst: vi.fn(async () => null) },
      articleTranslation: { findFirst: vi.fn(uneTraduction), findMany: vi.fn(traductions) },
      category: { findUnique: vi.fn(async () => ({ id: "c" })) },
      contentCitation: { findMany: vi.fn(async () => []) },
    },
  };
});
vi.mock("@/server/content-gen/quality/controle-cas-io", () => ({
  slugsCasNonConformes: async () => new Set<string>(),
}));

import { brevesPubliees } from "@/app/[locale]/actualites/_v2027/donnees";
import { findArticleBySlug, listPublishedArticles } from "@/lib/knowledge/readers";
import { getDbArticlesByCategorySlug } from "@/server/content-gen/blog/category-loader";
import { loadGuideForView, loadGuidesIndexForView } from "@/server/content-gen/guides/loader";
import { findRelatedArticles } from "@/server/content-gen/links/related-articles";

import { GET as imagesBlog } from "../sitemap-images-blog.xml/route";

const CACHEE = "images/axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre.webp";
const VISIBLE = "images/axion-ia-audit-ia-entreprise-prete-intelligence-artificielle-banniere.webp";

const LECTURES: ReadonlyArray<[string, () => Promise<string | null | undefined>]> = [
  ["liste du blog", async () => (await listPublishedArticles("fr"))[0]?.featuredImage],
  ["article", async () => (await findArticleBySlug("guide-essai", "fr"))?.featuredImage],
  [
    "rubrique du blog",
    async () => (await getDbArticlesByCategorySlug("blog-audits-ia", "fr"))[0]?.featuredImage,
  ],
  ["guide", async () => (await loadGuideForView("guide-essai", "fr"))?.featuredImage],
  ["liste des guides", async () => (await loadGuidesIndexForView("fr"))[0]?.featuredImage],
  ["liste des actualités", async () => (await brevesPubliees())[0]?.featuredImage],
  [
    "articles liés",
    async () =>
      (
        await findRelatedArticles({
          currentSlug: "autre",
          locale: "fr",
          limit: 3,
          articleTypes: ["blog", "guides"],
          currentTitle: "Guide",
        })
      )[0]?.imageUrl,
  ],
];

describe.each(LECTURES)("lecture « %s »", (_nom, lire) => {
  beforeEach(() => {
    bd.og = null;
  });

  it("ne rend pas une image cachée", async () => {
    bd.image = CACHEE;
    expect((await lire()) ?? null).toBeNull();
  });

  it("rend une image non cachée telle quelle", async () => {
    bd.image = VISIBLE;
    expect(await lire()).toBe(VISIBLE);
  });
});

describe("image de partage et plan d'images", () => {
  it("l'image de partage cachée est retirée, la visible est gardée", async () => {
    bd.image = VISIBLE;
    bd.og = `https://axion-ia.com/${CACHEE}`;
    expect((await findArticleBySlug("guide-essai", "fr"))?.ogImage).toBeNull();
    bd.og = `https://axion-ia.com/${VISIBLE}`;
    expect((await findArticleBySlug("guide-essai", "fr"))?.ogImage).toBe(bd.og);
  });

  it("le plan d'images du blog déclare l'illustration à la place d'une image cachée", async () => {
    bd.image = CACHEE;
    const cache = await (await imagesBlog()).text();
    expect(cache).not.toContain(CACHEE);
    expect(cache).toContain("/api/og/article/");
    bd.image = VISIBLE;
    expect(await (await imagesBlog()).text()).toContain(VISIBLE);
  });
});
