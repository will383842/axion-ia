/**
 * L'upsert admin du blog doit dire à la porte qualité le VRAI type du contenu.
 *
 * Une actualité (`Article.isNews = true`) publiée depuis un flux RSS n'est pas un
 * article de blog ordinaire : la porte applique des critères différents selon
 * `contentType`. Le lire dans le même select que les traductions évite une
 * requête supplémentaire et garantit que le type transmis correspond à la ligne
 * réellement éditée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const articleFindUniqueMock = vi.fn();
const controlerMiseAJourPorteMock = vi.fn();

const tx = {
  article: { update: vi.fn(async () => ({ id: "11111111-1111-4111-8111-111111111111" })) },
  articleSlugHistory: { create: vi.fn(async () => undefined) },
  articleTranslation: { upsert: vi.fn(async () => undefined) },
  articleTagOnArticle: {
    deleteMany: vi.fn(async () => undefined),
    createMany: vi.fn(async () => undefined),
  },
  activityLog: { create: vi.fn(async () => undefined) },
};

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: (args: unknown) => articleFindUniqueMock(args) },
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/admin-path", () => ({
  adminPath: (_locale: string, page: string) => `/fr/console/${page}`,
}));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForUrls: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/porte-qualite-mise-a-jour-io", () => ({
  controlerMiseAJourPorte: (entree: unknown, mode: unknown) =>
    controlerMiseAJourPorteMock(entree, mode),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { upsertArticleAction } from "@/features/admin-blog/actions";

const ARTICLE_ID = "11111111-1111-4111-8111-111111111111";

function formulaire(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const champs: Record<string, string> = {
    id: ARTICLE_ID,
    status: "draft",
    fr_title: "Titre FR",
    fr_slug: "titre-fr",
    fr_body_html: "<p>Corps FR</p>",
    en_title: "Title EN",
    en_slug: "title-en",
    en_body_html: "<p>Body EN</p>",
    ...overrides,
  };
  for (const [cle, valeur] of Object.entries(champs)) fd.set(cle, valeur);
  return fd;
}

function articleExistant(isNews: boolean) {
  return {
    isNews,
    translations: [
      { locale: "fr", slug: "titre-fr", body: "<p>Ancien corps FR</p>" },
      { locale: "en", slug: "title-en", body: "<p>Ancien corps EN</p>" },
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  controlerMiseAJourPorteMock.mockResolvedValue({
    action: "autoriser",
    verdict: {},
    avertissements: [],
  });
});

describe("upsert admin /blog — contentType transmis à la porte qualité", () => {
  it("une actualité RSS est notée comme blog_from_rss", async () => {
    articleFindUniqueMock.mockResolvedValue(articleExistant(true));

    const r = await upsertArticleAction({ ok: false, error: "" }, formulaire());

    expect(r).toMatchObject({ ok: true, id: ARTICLE_ID });
    expect(controlerMiseAJourPorteMock).toHaveBeenCalledTimes(1);
    const [entree, mode] = controlerMiseAJourPorteMock.mock.calls[0] as [
      { contentType: string },
      string,
    ];
    expect(entree.contentType).toBe("blog_from_rss");
    expect(mode).toBe("manuel");
  });

  it("un article de blog ordinaire reste noté comme blog_article", async () => {
    articleFindUniqueMock.mockResolvedValue(articleExistant(false));

    await upsertArticleAction({ ok: false, error: "" }, formulaire());

    const [entree] = controlerMiseAJourPorteMock.mock.calls[0] as [{ contentType: string }];
    expect(entree.contentType).toBe("blog_article");
  });
});
