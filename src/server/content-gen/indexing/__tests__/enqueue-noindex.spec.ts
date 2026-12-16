// @vitest-environment node
/**
 * Audit pages 2026-12 (M11) — un article que la page sert en `noindex` (note sous le plancher,
 * ressemblance trop forte) n'est JAMAIS soumis aux moteurs à la publication : même règle que le
 * sitemap (`articleDansLePlanBlog`). Un retrait ou une mise à jour (`update`, `delete`) part
 * toujours : le moteur doit voir le noindex ou la disparition. En cas de base muette, on soumet
 * (même comportement qu'avant).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  add: vi.fn().mockResolvedValue({ id: "j" }),
  trouve: vi.fn(),
}));
vi.mock("bullmq", () => ({
  Queue: vi.fn(() => ({ add: h.add, getJob: vi.fn().mockResolvedValue(undefined) })),
}));
vi.mock("@/server/seo-pilotage/controle-publication/planifier", () => ({
  planifierControlePublication: vi.fn().mockResolvedValue(1),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { article: { findUnique: h.trouve } } }));

import { enqueueIndexingForTier1, _resetIndexingQueuesForTest } from "../enqueue";

const base = {
  articleId: "a-1",
  slug: "mon-article",
  isNews: false,
  origin: "content-gen",
} as const;
const apres = new Date("2026-12-10T08:00:00Z");

beforeEach(() => {
  h.add.mockClear();
  h.trouve.mockReset();
  _resetIndexingQueuesForTest();
  process.env["REDIS_URL"] = "redis://test:6379";
  process.env["INDEXNOW_KEY"] = "k".repeat(32);
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
});

describe("enqueueIndexingForTier1 : jamais d'article noindex à la publication", () => {
  it("note 62 publiée après la barrière : rien n'est enfilé", async () => {
    h.trouve.mockResolvedValue({
      indexationTier: "tier_1_indexable",
      isNews: false,
      qualityScore: 62,
      plagiarismScore: null,
      publishedAt: apres,
    });
    const r = await enqueueIndexingForTier1(base);
    expect(r.indexnowEnqueued).toBe(false);
    expect(h.add).not.toHaveBeenCalled();
  });

  it("note 85 : enfilé", async () => {
    h.trouve.mockResolvedValue({
      indexationTier: "tier_1_indexable",
      isNews: false,
      qualityScore: 85,
      plagiarismScore: null,
      publishedAt: apres,
    });
    const r = await enqueueIndexingForTier1(base);
    expect(r.indexnowEnqueued).toBe(true);
    expect(h.add).toHaveBeenCalledTimes(1);
  });

  it("note 62 mais mise à jour ou retrait : enfilé (le moteur doit voir le changement)", async () => {
    h.trouve.mockResolvedValue({
      indexationTier: "tier_1_indexable",
      isNews: false,
      qualityScore: 62,
      plagiarismScore: null,
      publishedAt: apres,
    });
    await enqueueIndexingForTier1({ ...base, lifecycleEvent: "update" });
    await enqueueIndexingForTier1({ ...base, lifecycleEvent: "delete" });
    expect(h.add).toHaveBeenCalledTimes(2);
  });

  it("base muette ou article introuvable : enfilé", async () => {
    h.trouve.mockRejectedValue(new Error("db down"));
    expect((await enqueueIndexingForTier1(base)).indexnowEnqueued).toBe(true);
    h.trouve.mockResolvedValue(null);
    expect((await enqueueIndexingForTier1(base)).indexnowEnqueued).toBe(true);
  });
});
