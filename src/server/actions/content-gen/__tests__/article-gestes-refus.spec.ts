// Lot E1 — archive / retrait de Google / dépublication / restauration : les refus métier
// sont RENVOYÉS `{ ok:false, message }` (Next masque une erreur levée), sans aucune écriture.

import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  role: { value: "admin" },
  ecritures: [] as string[],
  compte: { value: 1 },
  article: { value: null as null | Record<string, unknown> },
  porte: vi.fn(async (..._a: unknown[]) => ({ action: "publier" }) as Record<string, unknown>),
  purge: vi.fn(async (..._a: unknown[]) => ({ cheminsRevalides: [] as string[] })),
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@axion-ia.com", role: h.role.value } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: async () => h.article.value,
      update: async () => {
        h.ecritures.push("article.update");
        return null;
      },
      updateMany: async (a: unknown) => {
        h.ecritures.push(`article.updateMany:${JSON.stringify((a as { where: unknown }).where)}`);
        return { count: h.compte.value };
      },
    },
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
  controlerMiseAJourPorte: (...a: unknown[]) => h.porte(...a),
}));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: (...a: unknown[]) => h.purge(...a),
}));

import { demoteArticle, archiveArticle, unarchiveArticle, rollbackArticle } from "../article";

function article(s: Record<string, unknown>) {
  return {
    id: "art-1",
    isNews: false,
    status: "published",
    indexationTier: "tier_1_indexable",
    publishedAt: null,
    translations: [
      { id: "t1", slug: "mon-slug", body: "x".repeat(80), title: "Titre", metaDescription: "m" },
    ],
    ...s,
  };
}

beforeEach(() => {
  h.role.value = "admin";
  h.ecritures.length = 0;
  h.compte.value = 1;
  h.article.value = article({});
  h.porte.mockClear();
  h.purge.mockClear();
  h.porte.mockResolvedValue({ action: "publier" });
});

const GESTES = [
  ["demoteArticle", demoteArticle],
  ["archiveArticle", archiveArticle],
  ["unarchiveArticle", unarchiveArticle],
  ["rollbackArticle", rollbackArticle],
] as const;

describe("article introuvable : refus renvoyé", () => {
  it.each(GESTES)("%s", async (_n, geste) => {
    h.article.value = null;
    const r = await geste("art-1");
    expect(r).toEqual({ ok: false, message: expect.stringMatching(/introuvable|n'existe plus/i) });
    expect(h.ecritures).toEqual([]);
  });
});

describe("mauvais statut : refus renvoyé", () => {
  it("retirer de Google un article déjà non indexé", async () => {
    h.article.value = article({ indexationTier: "tier_2_noindex_follow" });
    const r = await demoteArticle("art-1");
    expect(r.ok).toBe(false);
    expect(h.ecritures).toEqual([]);
  });
  it("restaurer un article qui n'est pas archivé", async () => {
    const r = await unarchiveArticle("art-1");
    expect(r.ok).toBe(false);
    expect(h.ecritures).toEqual([]);
  });
  it("dépublier un article qui n'est pas en ligne", async () => {
    h.article.value = article({ status: "draft" });
    const r = await rollbackArticle("art-1");
    expect(r.ok).toBe(false);
    expect(h.ecritures).toEqual([]);
  });
});

describe("restauration refusée par la porte qualité", () => {
  it("renvoie la raison en clair, sans écrire", async () => {
    h.article.value = article({ status: "archived" });
    h.porte.mockResolvedValue({ action: "retenir", raison: "un fait canonique est faux" });
    const r = await unarchiveArticle("art-1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("un fait canonique est faux");
    expect(h.ecritures).toEqual([]);
  });
  it("porte favorable : l'article est remis en ligne", async () => {
    h.article.value = article({ status: "archived" });
    expect(await unarchiveArticle("art-1")).toEqual({ ok: true });
    // Écriture gardée sur « archivé » : un article déjà remis en ligne n'est pas écrasé.
    expect(h.ecritures).toEqual(['article.updateMany:{"id":"art-1","status":"archived"}']);
  });
  it("lot F2 : 0 ligne modifiée (remis en ligne entre-temps) : refus renvoyé, ni revalidation ni journal", async () => {
    h.article.value = article({ status: "archived" });
    h.compte.value = 0;
    const r = await unarchiveArticle("art-1");
    expect(r).toEqual({
      ok: false,
      message: "Cet article n'est pas archivé : il n'y a rien à remettre en ligne.",
    });
  });
});

describe("succès et contrôle de rôle conservés", () => {
  it.each(GESTES)("%s réussit en ligne", async (nom, geste) => {
    h.article.value = nom === "unarchiveArticle" ? article({ status: "archived" }) : article({});
    expect(await geste("art-1")).toEqual({ ok: true });
  });
  it.each(GESTES)(
    "%s : un simple lecteur est refusé (erreur technique levée), rien n'est écrit",
    async (_n, geste) => {
      h.role.value = "reader";
      await expect(geste("art-1")).rejects.toThrow("forbidden");
      expect(h.ecritures).toEqual([]);
    },
  );
});

describe("remise en ligne : purge du CDN, comme à l'archivage", () => {
  it("purge les mêmes chemins que l'archivage", async () => {
    await archiveArticle("11111111-1111-4111-8111-111111111111");
    const archivage = h.purge.mock.calls[0]![0];
    h.purge.mockClear();
    h.article.value = article({ status: "archived" });
    await unarchiveArticle("11111111-1111-4111-8111-111111111111");
    expect(h.purge).toHaveBeenCalledTimes(1);
    expect(h.purge.mock.calls[0]![0]).toEqual(archivage);
    expect(h.purge.mock.calls[0]![2]).toBe("article-unarchive");
  });

  it("une purge en échec n'annule pas la remise en ligne", async () => {
    h.article.value = article({ status: "archived" });
    h.purge.mockRejectedValueOnce(new Error("cdn"));
    expect(await unarchiveArticle("11111111-1111-4111-8111-111111111111")).toEqual({ ok: true });
  });
});
