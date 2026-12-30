/** Défaut 11 : chaque geste de retrait ou de remise en ligne rafraîchit aussi les pages de la FAQ. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  article: null as null | Record<string, unknown>,
  faqs: [] as { slug: string }[],
  panneFaq: false,
  faqUpdate: vi.fn(async (_a: unknown) => ({ count: 1 })),
  suppressionsFaq: vi.fn(),
  purge: vi.fn(async (_chemins: string[], ..._r: unknown[]) => ({ cheminsRevalides: [] })),
}));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@axion-ia.com", role: "super_admin" } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: async () => h.article,
      update: async () => null,
      updateMany: async () => ({ count: 1 }),
      delete: async () => null,
    },
    fAQ: {
      findMany: async () => {
        if (h.panneFaq) throw new Error("base en panne");
        return h.faqs;
      },
      updateMany: h.faqUpdate,
      delete: h.suppressionsFaq,
      deleteMany: h.suppressionsFaq,
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
    contentGenAuditLog: { create: async () => null },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("bullmq", () => ({ Queue: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: async () => undefined }));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForUrls: async () => undefined,
  enqueueIndexingForArticle: async () => undefined,
}));
vi.mock("@/server/content-gen/porte-qualite-mise-a-jour-io", () => ({
  controlerMiseAJourPorte: async () => ({ action: "publier" }),
}));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: h.purge }));

import {
  archiveArticle,
  deleteArticle,
  demoteArticle,
  rollbackArticle,
  unarchiveArticle,
} from "../article";

const enLigne = {
  id: "art-1",
  isNews: false,
  status: "published",
  indexationTier: "tier_1_indexable",
  publishedAt: null,
  translations: [{ id: "t", slug: "s", body: "x".repeat(80), title: "T", metaDescription: "m" }],
};
const chemins = () => h.purge.mock.calls.flatMap((c) => c[0]);

beforeEach(() => {
  h.article = enLigne;
  h.faqs = [{ slug: "s-question-un" }, { slug: "s-question-deux" }];
  h.panneFaq = false;
  vi.clearAllMocks();
});

describe("la FAQ suit l'article", () => {
  it.each([
    ["archiver", () => archiveArticle("art-1")],
    ["dépublier", () => rollbackArticle("art-1")],
    [
      "remettre en ligne",
      () => {
        h.article = { ...enLigne, status: "archived" };
        return unarchiveArticle("art-1");
      },
    ],
  ])("%s : liste et pages de la FAQ rafraîchies, rien d'écrit ni supprimé", async (_n, geste) => {
    expect(await geste()).toEqual({ ok: true });
    expect(chemins()).toEqual(
      expect.arrayContaining(["/fr/faq", "/fr/faq/s-question-un", "/fr/faq/s-question-deux"]),
    );
    expect(h.faqUpdate).not.toHaveBeenCalled();
    expect(h.suppressionsFaq).not.toHaveBeenCalled();
  });

  it("retirer de Google : l'article reste lisible, la FAQ ne bouge pas", async () => {
    await demoteArticle("art-1");
    expect(chemins()).not.toContain("/fr/faq");
  });

  it("supprimer l'article : ses questions sont archivées, jamais remises en ligne ni supprimées", async () => {
    expect(await deleteArticle("art-1", "SUPPRIMER")).toEqual({ ok: true });
    expect(h.faqUpdate).toHaveBeenCalledWith({
      where: { parentArticleId: "art-1", status: "published" },
      data: { status: "archived" },
    });
    expect(h.suppressionsFaq).not.toHaveBeenCalled();
    expect(chemins()).toContain("/fr/faq/s-question-un");
  });

  it("lecture de la FAQ en panne : le retrait de l'article réussit quand même", async () => {
    h.panneFaq = true;
    expect(await archiveArticle("art-1")).toEqual({ ok: true });
  });

  it("aucune question tirée de l'article : pas de rafraîchissement inutile", async () => {
    h.faqs = [];
    await archiveArticle("art-1");
    expect(chemins()).not.toContain("/fr/faq");
  });
});
