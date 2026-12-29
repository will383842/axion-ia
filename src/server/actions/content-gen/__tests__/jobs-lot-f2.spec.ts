/** Lot F2 (G) — « Relancer tous les échecs » et la suppression en masse RENVOIENT leurs refus. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn(), deleteMany: vi.fn(), articleFindMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { count: async () => 0, findMany: m.findMany, deleteMany: m.deleteMany },
    article: { findMany: m.articleFindMany },
  },
}));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u", email: "a@b.c", role: "admin" }),
  requireSuperAdmin: async () => ({ userId: "u", email: "a@b.c", role: "super_admin" }),
}));
vi.mock("bullmq", async (orig) => {
  const actual = await orig<typeof import("bullmq")>();
  return { ...actual, Queue: vi.fn(() => ({ add: vi.fn(), getJob: vi.fn() })) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { deleteFailedJobs, retryAllFailed } from "../jobs";

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.articleFindMany.mockResolvedValue([]);
  process.env["REDIS_URL"] = "redis://stub.invalid:6379";
});

describe("retryAllFailed", () => {
  it("file de génération injoignable : refus RENVOYÉ, rien n'est lu ni modifié", async () => {
    delete process.env["REDIS_URL"];
    const r = await retryAllFailed();
    expect(r).toEqual({ ok: false, message: expect.stringContaining("REDIS_URL absent") });
    expect(m.findMany).not.toHaveBeenCalled();
  });
  it("aucun échec : succès à 0", async () => {
    m.findMany.mockResolvedValue([]);
    expect(await retryAllFailed()).toMatchObject({ ok: true, count: 0 });
  });
});

describe("deleteFailedJobs", () => {
  it("confirmation différente du compte : refus RENVOYÉ, rien n'est supprimé", async () => {
    m.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    const r = await deleteFailedJobs(5);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Rien n'a été supprimé");
    expect(m.deleteMany).not.toHaveBeenCalled();
  });
  it("confirmation exacte : suppression et compte renvoyé", async () => {
    m.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    m.deleteMany.mockResolvedValue({ count: 2 });
    expect(await deleteFailedJobs(2)).toMatchObject({ ok: true, count: 2 });
  });
  it("exclut les jobs du dépôt manuel et ceux qui ont produit un article", async () => {
    m.articleFindMany.mockResolvedValue([
      { generatedByJobId: "job-article" },
      { generatedByJobId: "job-article-2" },
    ]);
    m.findMany.mockResolvedValue([{ id: "a" }]);
    m.deleteMany.mockResolvedValue({ count: 1 });
    await deleteFailedJobs(1);
    const where = m.findMany.mock.calls[0]![0].where;
    expect(where.OR).toEqual([{ createdBy: null }, { createdBy: { not: "depot-manuel" } }]);
    expect(where.id).toEqual({ notIn: ["job-article", "job-article-2"] });
  });
});
