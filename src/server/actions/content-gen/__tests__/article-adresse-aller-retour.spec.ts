/** Adresse A → B → A → C : l'ancienne adresse déjà notée pour CE MÊME article n'est pas un refus. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  adresse: "a",
  historique: new Map<string, string>(),
  autre: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    articleSlugHistory: {
      findUnique: async (a: { where: { oldLocale_oldSlug: { oldSlug: string } } }) => {
        const articleId = h.historique.get(a.where.oldLocale_oldSlug.oldSlug);
        return articleId ? { articleId } : null;
      },
      create: async (a: { data: { articleId: string; oldSlug: string } }) => {
        if (h.historique.has(a.data.oldSlug)) {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        h.historique.set(a.data.oldSlug, a.data.articleId);
      },
    },
    articleTranslation: {
      update: async (a: { data: { slug: string } }) => {
        h.adresse = a.data.slug;
      },
    },
    article: { update: async () => ({}) },
  };
  return {
    prisma: {
      article: {
        findUnique: async () => ({
          id: "art1",
          status: "draft",
          isNews: false,
          indexationTier: "tier_2_noindex_follow",
          publishedAt: null,
          translations: [{ id: "t1", slug: h.adresse, title: "Titre", body: "" }],
        }),
      },
      $transaction: async (f: (t: typeof tx) => Promise<void>) => f(tx),
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/porte-qualite-mise-a-jour-io", () => ({
  controlerMiseAJourPorte: async () => ({ action: "inerte" }),
}));
vi.mock("../article-purge", () => ({ purgerArticleRetire: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));
vi.mock("../_auth", () => ({
  requireAdmin: () => Promise.resolve({ userId: "u1", role: "admin" }),
  requireAdminWriteRateLimited: () => Promise.resolve({ userId: "u1", role: "admin" }),
}));

import { updateArticle } from "../article";

const renommer = (slug: string) =>
  updateArticle({ articleId: "art1", title: "Titre", body: `<p>${"x".repeat(80)}</p>`, slug });

beforeEach(() => {
  h.adresse = "a";
  h.historique.clear();
});

describe("historique des adresses", () => {
  it("A → B → A → C : accepté, les deux anciennes adresses restent", async () => {
    for (const slug of ["b", "a", "c"]) expect(await renommer(slug)).toEqual({ ok: true });
    expect(h.adresse).toBe("c");
    expect([...h.historique]).toEqual([
      ["a", "art1"],
      ["b", "art1"],
    ]);
  });

  it("ancienne adresse d'un AUTRE article : toujours refusé", async () => {
    h.historique.set("a", "autre");
    const r = await renommer("z");
    expect(r.ok).toBe(false);
    expect(h.adresse).toBe("a");
  });
});
