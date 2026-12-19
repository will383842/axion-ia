import { describe, expect, it, vi, beforeEach } from "vitest";
import { segmentForArticleType } from "@/server/content-gen/links/related-articles";
import { lienSansPrefixeLangue } from "@/lib/content/liens-internes";

vi.mock("@/lib/knowledge/readers", () => ({
  findArticleBySlug: vi.fn(),
  listPublishedArticles: vi.fn(),
}));

vi.mock("@/content/transversal", () => ({
  BLOG_POSTS: [
    {
      slug: "fixture-fs-post",
      publishedAt: "2026-04-01",
      updatedAt: "2026-04-02",
      readingTime: "5 min",
      author: "Will",
      category: "Cas d'usage",
      tags: ["fixture"],
      format: "article",
      qualityScore: 80,
      fr: {
        title: "Article FS de test",
        excerpt: "Excerpt FS",
        body: "Body FS.",
      },
      en: {
        title: "FS test article",
        excerpt: "FS excerpt",
        body: "FS body.",
      },
    },
  ],
  getBlogPost: vi.fn((slug: string) =>
    slug === "fixture-fs-post"
      ? {
          slug: "fixture-fs-post",
          publishedAt: "2026-04-01",
          updatedAt: "2026-04-02",
          readingTime: "5 min",
          author: "Will",
          category: "Cas d'usage",
          tags: ["fixture"],
          format: "article",
          qualityScore: 80,
          fr: { title: "Article FS de test", excerpt: "Excerpt FS", body: "Body FS." },
          en: { title: "FS test article", excerpt: "FS excerpt", body: "FS body." },
        }
      : null,
  ),
}));

vi.mock("@/content/blog", () => ({
  resolveTier: vi.fn(() => "tier-2-noindex-follow"),
}));

// Sans base : chaque lecture Prisma du loader est simulée vide.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentCitation: { findMany: vi.fn(async () => []) },
    article: { findUnique: vi.fn(async () => null) },
    articleTranslation: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
  },
}));

import {
  loadBlogArticleForView,
  loadBlogIndexForView,
  loadPeopleAlsoAsk,
  loadAdjacentArticlesByType,
  hrefForArticle,
} from "../loader";
import { prisma } from "@/lib/prisma";
import { findArticleBySlug, listPublishedArticles } from "@/lib/knowledge/readers";

const mockFindArticleBySlug = vi.mocked(findArticleBySlug);
const mockListPublishedArticles = vi.mocked(listPublishedArticles);

describe("loadBlogArticleForView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("audit M6 : les sources ne listent que les liens vivants (isAlive)", async () => {
    mockFindArticleBySlug.mockResolvedValue({
      id: "article-uuid-m6",
      type: "article",
      slug: "db-article",
      title: "DB Article",
      excerpt: "e",
      body: "b",
      bodyText: "b",
      metaTitle: null,
      metaDescription: null,
      locale: "fr",
      publishedAt: new Date("2026-05-10"),
      updatedAt: new Date("2026-05-11"),
    });
    await loadBlogArticleForView("db-article", "fr");
    const appel = vi.mocked(prisma.contentCitation.findMany).mock.calls[0]?.[0];
    expect(appel?.where).toMatchObject({
      articleId: "article-uuid-m6",
      externalReference: { isAlive: true },
    });
  });

  it("returns DB article when present (DB-first)", async () => {
    mockFindArticleBySlug.mockResolvedValue({
      id: "article-uuid-1",
      type: "article",
      slug: "db-article",
      title: "DB Article",
      excerpt: "DB excerpt",
      body: "DB body content here.",
      bodyText: "DB body content here.",
      metaTitle: null,
      metaDescription: null,
      locale: "fr",
      publishedAt: new Date("2026-05-10"),
      updatedAt: new Date("2026-05-11"),
    });

    const view = await loadBlogArticleForView("db-article", "fr");

    expect(view).not.toBeNull();
    expect(view?.source).toBe("db");
    expect(view?.title).toBe("DB Article");
    expect(view?.body).toBe("DB body content here.");
    expect(view?.publishedAt).toBe("2026-05-10");
    expect(view?.updatedAt).toBe("2026-05-11");
    expect(view?.fsPost).toBeNull();
  });

  // VIS-02/03/08 (audit visibilité 2026-06-05) — le loader doit refléter le tier
  // RÉEL de l'Article (avant : hardcodé tier-2) + exposer directAnswer + alt hero.
  const dbBase = {
    id: "a1",
    type: "article" as const,
    slug: "vis-test",
    title: "VIS",
    excerpt: "ex",
    body: "<h2>Titre</h2><p>Corps.</p>",
    bodyText: "Titre Corps.",
    metaTitle: null,
    metaDescription: null,
    locale: "fr" as const,
    publishedAt: new Date("2026-05-10"),
    updatedAt: new Date("2026-05-10"),
  };

  it("retire la mention d'un document interne du point clé et de la citation expert", async () => {
    const mention = " (source : Axion-IA — Livrables audit type)";
    mockFindArticleBySlug.mockResolvedValue({ ...dbBase });
    vi.mocked(prisma.article.findUnique).mockResolvedValueOnce({
      category: null,
      tags: [],
      faqJson: null,
      keyTakeaway: `Un audit dure deux semaines.${mention}`,
      expertQuoteName: "Expert",
      expertQuoteTitle: null,
      expertQuoteText: `Le livrable cadre tout.${mention}`,
    } as never);

    const view = await loadBlogArticleForView("vis-test", "fr");
    expect(view?.keyTakeaway).toBe("Un audit dure deux semaines.");
    expect(view?.expertQuote?.text).toBe("Le livrable cadre tout.");
  });

  it("VIS-02 maps tier_1_indexable → tier-1-indexable (article promu indexable)", async () => {
    mockFindArticleBySlug.mockResolvedValue({ ...dbBase, indexationTier: "tier_1_indexable" });
    const view = await loadBlogArticleForView("vis-test", "fr");
    expect(view?.tier).toBe("tier-1-indexable");
  });

  it("VIS-02 maps tier_3_noindex_nofollow → tier-3-noindex-nofollow", async () => {
    mockFindArticleBySlug.mockResolvedValue({
      ...dbBase,
      indexationTier: "tier_3_noindex_nofollow",
    });
    const view = await loadBlogArticleForView("vis-test", "fr");
    expect(view?.tier).toBe("tier-3-noindex-nofollow");
  });

  it("VIS-02 defaults to tier-2 when tier absent (KnowledgeEntry path)", async () => {
    mockFindArticleBySlug.mockResolvedValue({ ...dbBase });
    const view = await loadBlogArticleForView("vis-test", "fr");
    expect(view?.tier).toBe("tier-2-noindex-follow");
  });

  it("VIS-03/08 exposes directAnswer + featuredImageAlt from DB", async () => {
    mockFindArticleBySlug.mockResolvedValue({
      ...dbBase,
      indexationTier: "tier_1_indexable",
      directAnswer: "Réponse directe optimisée snippet 0.",
      featuredImageAlt: "Alt sémantique image-bank",
    });
    const view = await loadBlogArticleForView("vis-test", "fr");
    expect(view?.directAnswer).toBe("Réponse directe optimisée snippet 0.");
    expect(view?.featuredImageAlt).toBe("Alt sémantique image-bank");
  });

  it("VIS-03/08 directAnswer + featuredImageAlt are null for FS articles", async () => {
    mockFindArticleBySlug.mockResolvedValue(null);
    const view = await loadBlogArticleForView("fixture-fs-post", "fr");
    expect(view?.source).toBe("fs");
    expect(view?.directAnswer).toBeNull();
    expect(view?.featuredImageAlt).toBeNull();
  });

  it("falls back to FS when DB returns null", async () => {
    mockFindArticleBySlug.mockResolvedValue(null);

    const view = await loadBlogArticleForView("fixture-fs-post", "fr");

    expect(view).not.toBeNull();
    expect(view?.source).toBe("fs");
    expect(view?.title).toBe("Article FS de test");
    expect(view?.body).toBe("Body FS.");
    expect(view?.fsPost).not.toBeNull();
  });

  it("returns null when neither DB nor FS has the slug", async () => {
    mockFindArticleBySlug.mockResolvedValue(null);

    const view = await loadBlogArticleForView("non-existent-slug", "fr");

    expect(view).toBeNull();
  });

  it("falls back to FS when DB throws", async () => {
    mockFindArticleBySlug.mockRejectedValue(new Error("DB down"));

    const view = await loadBlogArticleForView("fixture-fs-post", "fr");

    expect(view?.source).toBe("fs");
    expect(view?.title).toBe("Article FS de test");
  });

  it("estimates reading time from body when DB has none", async () => {
    const body = "Word ".repeat(600).trim(); // 600 words → ~3 min
    mockFindArticleBySlug.mockResolvedValue({
      id: "1",
      type: "article",
      slug: "rt-test",
      title: "Reading time test",
      excerpt: null,
      body,
      bodyText: body,
      metaTitle: null,
      metaDescription: null,
      locale: "fr",
      publishedAt: new Date("2026-05-10"),
      updatedAt: new Date("2026-05-10"),
    });

    const view = await loadBlogArticleForView("rt-test", "fr");
    expect(view?.readingTime).toBe("3 min");
  });
});

describe("loadBlogIndexForView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("merges DB and FS articles, DB taking priority on slug conflict", async () => {
    mockListPublishedArticles.mockResolvedValue([
      {
        id: "uuid-1",
        slug: "db-only-post",
        title: "DB only",
        excerpt: "DB excerpt",
        publishedAt: new Date("2026-05-01"),
        readingTime: 8,
        author: { slug: "manon", name: "Manon" },
        category: null,
        indexationTier: "tier_1_indexable",
        featuredImage: "https://images.unsplash.com/photo-db-only",
        featuredImageAlt: "Illustration DB only",
      },
    ]);

    const list = await loadBlogIndexForView("fr");

    expect(list).toHaveLength(2);
    expect(list[0]?.source).toBe("db");
    expect(list[0]?.slug).toBe("db-only-post");
    // 02/12/2026 — la ligne en base porte encore la persona, la carte affiche Williams Jullin.
    expect(list[0]?.author).toBe("Williams Jullin");
    // Miniatures (audit 2026-06-24) — la hero remonte jusqu'à la vue liste.
    expect(list[0]?.featuredImage).toBe("https://images.unsplash.com/photo-db-only");
    expect(list[0]?.featuredImageAlt).toBe("Illustration DB only");
    expect(list[1]?.source).toBe("fs");
    expect(list[1]?.slug).toBe("fixture-fs-post");
  });

  it("dedups when DB has same slug as FS (DB wins)", async () => {
    mockListPublishedArticles.mockResolvedValue([
      {
        id: "uuid-1",
        slug: "fixture-fs-post",
        title: "DB version",
        excerpt: "DB excerpt overriding FS",
        publishedAt: new Date("2026-05-10"),
        readingTime: 8,
        author: { slug: "manon", name: "Manon" },
        category: null,
        indexationTier: "tier_1_indexable",
        featuredImage: null,
        featuredImageAlt: null,
      },
    ]);

    const list = await loadBlogIndexForView("fr");

    expect(list).toHaveLength(1);
    expect(list[0]?.source).toBe("db");
    expect(list[0]?.title).toBe("DB version");
  });

  it("orders same-day articles newest-first (fix 2026-07-17)", async () => {
    // Régression : `view.publishedAt` est tronqué au jour (isoDate) → les
    // articles d'un même jour étaient à égalité, et l'ancien comparateur
    // (jamais 0) laissait V8 INVERSER le groupe → le plus ancien du jour
    // s'affichait en tête du hub toute la journée (Trappes 08h01 devant
    // Neuilly-Plaisance 21h46 en prod). Le tri utilise désormais le
    // timestamp complet côté DB.
    const mkRow = (slug: string, iso: string) => ({
      id: `uuid-${slug}`,
      slug,
      title: slug,
      excerpt: "",
      publishedAt: new Date(iso),
      readingTime: 5,
      author: { slug: "manon", name: "Manon" },
      category: null,
      indexationTier: "tier_1_indexable" as const,
      featuredImage: null,
      featuredImageAlt: null,
    });
    // listPublishedArticles renvoie déjà DESC (Prisma orderBy publishedAt desc).
    mockListPublishedArticles.mockResolvedValue([
      mkRow("soir-21h46", "2026-07-17T19:46:33Z"),
      mkRow("midi-14h46", "2026-07-17T12:46:28Z"),
      mkRow("matin-08h01", "2026-07-17T06:01:30Z"),
    ]);

    const list = await loadBlogIndexForView("fr");

    expect(list.map((a) => a.slug)).toEqual([
      "soir-21h46",
      "midi-14h46",
      "matin-08h01",
      "fixture-fs-post", // FS plus ancien (2026-04-01) → dernier
    ]);
  });

  it("returns FS-only when DB is empty", async () => {
    mockListPublishedArticles.mockResolvedValue([]);

    const list = await loadBlogIndexForView("fr");

    expect(list).toHaveLength(1);
    expect(list[0]?.source).toBe("fs");
  });

  it("falls back to FS-only when DB throws", async () => {
    mockListPublishedArticles.mockRejectedValue(new Error("DB error"));

    const list = await loadBlogIndexForView("fr");

    expect(list).toHaveLength(1);
    expect(list[0]?.source).toBe("fs");
  });

  it("sorts results by publishedAt DESC", async () => {
    mockListPublishedArticles.mockResolvedValue([
      {
        id: "u1",
        slug: "older-db",
        title: "Older",
        excerpt: null,
        publishedAt: new Date("2026-03-01"),
        readingTime: null,
        author: null,
        category: null,
        indexationTier: "tier_1_indexable",
        featuredImage: null,
        featuredImageAlt: null,
      },
      {
        id: "u2",
        slug: "newer-db",
        title: "Newer",
        excerpt: null,
        publishedAt: new Date("2026-06-01"),
        readingTime: null,
        author: null,
        category: null,
        indexationTier: "tier_1_indexable",
        featuredImage: null,
        featuredImageAlt: null,
      },
    ]);

    const list = await loadBlogIndexForView("fr");

    expect(list[0]?.slug).toBe("newer-db");
    expect(list[1]?.slug).toBe("fixture-fs-post");
    expect(list[2]?.slug).toBe("older-db");
  });
});

describe("loadPeopleAlsoAsk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("article courant introuvable → [] sans lire les candidats", async () => {
    expect(await loadPeopleAlsoAsk("inconnu", "fr")).toEqual([]);
    expect(prisma.articleTranslation.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.articleTranslation.findMany).not.toHaveBeenCalled();
  });

  it("transmet titre, catégorie et href ; ignore les villes citées dans le corps", async () => {
    const ligne = (slug: string, question: string, categoryId: string, isNews = false) => ({
      slug,
      title: "Facturation : retour d'expérience",
      article: {
        faqJson: [{ question, answer: "Réponse." }],
        isNews,
        categoryId,
        publishedAt: new Date("2026-06-01"),
        mentionedCities: ["grenoble"],
      },
    });
    vi.mocked(prisma.articleTranslation.findFirst).mockResolvedValueOnce({
      title: "IA à Angers : la facturation",
      article: { categoryId: "cat-1", mentionedCities: ["grenoble", "angers"] },
    } as never);
    vi.mocked(prisma.articleTranslation.findMany).mockResolvedValueOnce([
      ligne("actu-facturation", "Quoi de neuf ?", "cat-1", true),
      ligne("guide-facturation", "Par où commencer ?", "cat-1"),
      ligne("autre-categorie", "Pour qui ?", "cat-2"),
      ligne("facturation-grenoble", "Qui appeler à Grenoble ?", "cat-1"),
    ] as never);

    expect(await loadPeopleAlsoAsk("ia-angers", "fr")).toEqual([
      { question: "Quoi de neuf ?", href: "/fr/actualites/actu-facturation" },
      { question: "Par où commencer ?", href: "/fr/guides/guide-facturation" },
    ]);
  });
});

// V1-6 — aucun lien généré ne doit pointer vers une URL redirigée (sans préfixe de langue).
describe("liens internes — préfixe de langue (V1-6)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("hrefForArticle préfixe toujours la langue, pour les trois segments", () => {
    expect(hrefForArticle("a", true, "fr")).toBe("/fr/actualites/a");
    expect(hrefForArticle("guide-a", false, "fr")).toBe("/fr/guides/guide-a");
    expect(hrefForArticle("a", false, "fr")).toBe("/fr/blog/a");
    expect(hrefForArticle("a", null, "en")).toBe("/en/blog/a");
  });

  it("précédent/suivant (actualités et guides) portent /fr", async () => {
    const rangee = (slug: string) => ({
      slug,
      title: slug,
      article: { publishedAt: new Date("2026-06-01") },
    });
    vi.mocked(prisma.articleTranslation.findMany).mockResolvedValueOnce([
      rangee("n3"),
      rangee("n2"),
      rangee("n1"),
    ] as never);
    const news = await loadAdjacentArticlesByType("n2", "fr", "news");
    expect(news.prev?.href).toBe("/fr/actualites/n1");
    expect(news.next?.href).toBe("/fr/actualites/n3");

    vi.mocked(prisma.articleTranslation.findMany).mockResolvedValueOnce([
      rangee("guide-b"),
      rangee("guide-a"),
    ] as never);
    const guides = await loadAdjacentArticlesByType("guide-b", "fr", "guides");
    expect(guides.prev?.href).toBe("/fr/guides/guide-a");
  });
});

describe("liens internes — pages sans lien /blog/ nu (V1-6)", () => {
  const PAGES = [
    "src/app/[locale]/connaissances/[slug]/page.tsx",
    "src/app/[locale]/guides/[slug]/page.tsx",
  ];

  // Les pages passent un href SANS préfixe (`/blog/<slug>`) à `ArticleCard`, dont le `Link`
  // next-intl ajoute `/fr`. Ce href est construit par `segmentForArticleType` : on teste la
  // sortie réelle de cette fonction, puis le chemin complet jusqu'à l'URL rendue.
  const hrefDePage = (type: Parameters<typeof segmentForArticleType>[0] | null, slug: string) =>
    `/${segmentForArticleType(type ?? "blog")}/${slug}`;
  const urlRendue = (href: string, locale = "fr") => `/${locale}${lienSansPrefixeLangue(href)}`;

  it.each(PAGES)(
    "%s : aucun href /blog/ nu en dur, aucun /fr doublé, passe par la fonction",
    async (fichier) => {
      const { readFileSync } = await import("node:fs");
      const { resolve } = await import("node:path");
      const source = readFileSync(resolve(process.cwd(), fichier), "utf8");
      expect(source).not.toMatch(/href:\s*`\/blog\//);
      expect(source).not.toMatch(/\/fr\/fr\//);
      expect(source).toMatch(/href:\s*`\/\$\{segmentForArticleType\(/);
    },
  );

  it.each(["blog", "guides", "news", null] as const)(
    "chaque page produit un lien rendu /fr/<segment>/<slug> (type %s), sans /fr doublé",
    (type) => {
      const segment = type === "news" ? "actualites" : type === "guides" ? "guides" : "blog";
      const href = hrefDePage(type, "mon-article");
      expect(href).toBe(`/${segment}/mon-article`);
      expect(urlRendue(href)).toBe(`/fr/${segment}/mon-article`);
      expect(urlRendue(href)).not.toMatch(/\/fr\/fr\//);
    },
  );

  it("un href déjà préfixé n'est jamais doublé au rendu", () => {
    expect(urlRendue("/fr/blog/mon-article")).toBe("/fr/blog/mon-article");
    expect(urlRendue("/fr/fr/blog/mon-article")).toBe("/fr/blog/mon-article");
  });
});
