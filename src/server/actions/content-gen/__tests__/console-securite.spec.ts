// Console content-gen — durcissement (audit cg-console 2026-12-16, défauts 1, 2, 8 + constat 9 complétude).
//
// 1. Le rôle « editor » est refusé par un RETOUR `{ ok: false, message }` en français
//    (une erreur levée est masquée par Next) sur les plafonds, le coupe-circuit,
//    la remise à zéro de dépense, les suppressions et les policies.
// 2. Les erreurs de validation d'un article sont renvoyées en français, sans lever.
// 8. `resetUsageStats` (action orpheline) n'existe plus.
// 9. Retirer un article purge aussi Cloudflare (chemins canoniques, listes, sitemaps).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  role: { value: "editor" },
  prismaCalls: [] as string[],
  purge: vi.fn(async (_c: ReadonlyArray<string>) => ({ cheminsRevalides: [] })),
  articleFind: vi.fn(async (_a?: unknown) => ({
    id: "art-1",
    isNews: false,
    status: "published",
    indexationTier: "tier_1_indexable",
    publishedAt: null,
    translations: [{ id: "t1", slug: "mon-slug", body: "x".repeat(80), title: "Titre" }],
  })),
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@axion-ia.com", role: h.role.value } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 }),
}));
vi.mock("@/lib/prisma", () => {
  const trace = (n: string) => async () => {
    h.prismaCalls.push(n);
    return null;
  };
  return {
    prisma: {
      providerConfig: { update: trace("provider.update"), findUnique: trace("provider.find") },
      contentGenConfig: { upsert: trace("config.upsert"), findUnique: trace("config.find") },
      contentGenAuditLog: { create: trace("audit") },
      article: {
        findUnique: (a: unknown) => h.articleFind(a),
        delete: trace("article.delete"),
        update: trace("article.update"),
      },
      coverageCampaign: { findUnique: trace("camp.find"), delete: trace("camp.delete") },
      contentGenJob: { updateMany: trace("job.updateMany") },
      $transaction: trace("tx"),
    },
  };
});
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
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: (c: ReadonlyArray<string>) => h.purge(c),
}));

import { updateProvider, resetProviderSpend } from "../providers";
import { activateKillSwitch, deactivateKillSwitch } from "../kill-switch";
import { deleteArticle, updateArticle, archiveArticle, rollbackArticle } from "../article";
import { deleteCampaignPermanently } from "../coverage";
import {
  updateBatchSettings,
  updateMaxPublishPerDay,
  updateVolumeBudget,
  updatePolicies,
  updateLlmsTxt,
  updateQualityLoop,
  updateQaPolicies,
  updateSearchIntentDistribution,
} from "../policies";

beforeEach(() => {
  h.role.value = "editor";
  h.prismaCalls.length = 0;
  h.purge.mockClear();
});

const REFUS = { ok: false, message: "Réservé aux administrateurs." };

describe("rôle editor refusé par un retour (défaut 1)", () => {
  it("plafonds fournisseur et remise à zéro de dépense", async () => {
    await expect(
      updateProvider({ id: "p1", enabled: true, model: "gpt-4o", monthlyCapUsd: 10 }),
    ).resolves.toEqual(REFUS);
    await expect(resetProviderSpend("p1")).resolves.toEqual(REFUS);
  });
  it("coupe-circuit", async () => {
    await expect(activateKillSwitch("raison")).resolves.toEqual(REFUS);
    await expect(deactivateKillSwitch()).resolves.toEqual(REFUS);
  });
  it("suppression d'article et de campagne", async () => {
    await expect(deleteArticle("art-1", "SUPPRIMER")).resolves.toEqual(REFUS);
    await expect(deleteCampaignPermanently("camp-1")).resolves.toEqual(REFUS);
  });
  it("policies (écritures)", async () => {
    const vide = {} as never;
    await expect(updateBatchSettings(vide)).resolves.toEqual(REFUS);
    await expect(updateMaxPublishPerDay(10)).resolves.toEqual(REFUS);
    await expect(updateVolumeBudget(vide)).resolves.toEqual(REFUS);
    await expect(updatePolicies(vide)).resolves.toEqual(REFUS);
    await expect(updateLlmsTxt("x")).resolves.toEqual(REFUS);
    await expect(updateQualityLoop(vide)).resolves.toEqual(REFUS);
    await expect(updateQaPolicies(vide)).resolves.toEqual(REFUS);
    await expect(updateSearchIntentDistribution(vide)).resolves.toEqual(REFUS);
  });
  it("aucune écriture en base pour un éditeur", () => {
    expect(h.prismaCalls).toEqual([]);
  });
});

describe("erreurs de validation renvoyées en français (défaut 2)", () => {
  beforeEach(() => {
    h.role.value = "admin";
  });
  it("titre trop court", async () => {
    const r = await updateArticle({ articleId: "art-1", title: "ab", body: "x".repeat(80) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/titre/i);
  });
  it("corps trop court", async () => {
    const r = await updateArticle({ articleId: "art-1", title: "Un titre", body: "court" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/corps/i);
  });
  it("mauvaise confirmation de suppression : message, pas d'erreur", async () => {
    const r = await deleteArticle("art-1", "nope");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/SUPPRIMER/);
    expect(h.prismaCalls).not.toContain("article.delete");
  });
});

describe("retrait d'un article : purge Cloudflare (constat 9)", () => {
  beforeEach(() => {
    h.role.value = "admin";
  });
  it("archiver purge le canonique, les listes et les sitemaps", async () => {
    await archiveArticle("art-1");
    expect(h.purge).toHaveBeenCalledTimes(1);
    const chemins = h.purge.mock.calls[0]![0];
    expect(chemins).toEqual(
      expect.arrayContaining([
        "/fr/blog/mon-slug",
        "/fr/blog",
        "/fr/guides",
        "/sitemap.xml",
        "/sitemap-index.xml",
      ]),
    );
  });
  it("rollback purge aussi", async () => {
    await rollbackArticle("art-1");
    expect(h.purge).toHaveBeenCalledTimes(1);
  });
});

describe("action orpheline (défaut 8)", () => {
  it("resetUsageStats n'existe plus", () => {
    const src = readFileSync(join(__dirname, "..", "external-links.ts"), "utf8");
    expect(src).not.toMatch(/resetUsageStats/);
  });
});
