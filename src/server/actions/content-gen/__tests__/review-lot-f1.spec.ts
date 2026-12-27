/**
 * Lot F1 — écrans de la console du générateur de contenus : décisions de relecture sûres.
 * Rejet en masse atomique, fiche déjà traitée RENVOYÉE (jamais levée), promotion restaurée à
 * l'identique, demandes de modifications simultanées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewUpdateMany = vi.fn();
const reviewFindUnique = vi.fn();
const reviewFindMany = vi.fn();
const jobUpdate = vi.fn();
const jobUpdateMany = vi.fn();
const queueAdd = vi.fn();
const activityLog = vi.fn();
const transaction = vi.fn();

import { avecCorps, avecCorpsListe } from "./corps-neutre";

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    factCheckClaim: { findMany: async () => [] },
    reviewQueue: {
      updateMany: (a: unknown) => reviewUpdateMany(a),
      findUnique: async (a: unknown) => avecCorps(await reviewFindUnique(a)),
      findMany: async (a: unknown) => avecCorpsListe(await reviewFindMany(a)),
    },
    contentGenJob: {
      update: (a: unknown) => jobUpdate(a),
      updateMany: (a: unknown) => jobUpdateMany(a),
    },
    contentGenConfig: { findUnique: async () => null },
    $transaction: (ops: unknown) => transaction(ops, prisma),
  };
  return { prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: (...a: unknown[]) => queueAdd(...a),
    getJob: async () => null,
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => activityLog(a),
}));

import {
  approveReview,
  bulkRejectReviews,
  promoteToTier1,
  rejectReview,
  requestEdits,
} from "../review";

const MESSAGE = "Cette fiche a déjà été traitée. Rechargez la page.";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  reviewFindUnique.mockResolvedValue({
    jobId: "job-1",
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    promotedToTier1At: null,
    job: { status: "needs_review", qualityScore: 80, qualityImprovementAttempts: 0 },
  });
  reviewFindMany.mockResolvedValue([]);
  jobUpdate.mockResolvedValue({});
  jobUpdateMany.mockResolvedValue({ count: 0 });
  queueAdd.mockResolvedValue({});
  transaction.mockImplementation(async (ops: unknown, tx: unknown) => {
    if (typeof ops === "function") return (ops as (t: unknown) => Promise<unknown>)(tx);
    for (const op of ops as unknown[]) await op;
    return undefined;
  });
});

describe("rejet en masse (M2) — transaction et condition rejouée", () => {
  it("la condition rejoue status=pending et le score (lte), dans une transaction interactive", async () => {
    reviewFindMany
      .mockResolvedValueOnce([{ id: "r1" }, { id: "r2" }]) // candidats
      .mockResolvedValueOnce([{ id: "r1" }]); // réellement rejetées
    reviewUpdateMany.mockResolvedValue({ count: 1 });
    await bulkRejectReviews(50, 100);
    expect(transaction.mock.calls[0]![0]).toBeTypeOf("function");
    const args = reviewUpdateMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where["status"]).toBe("pending");
    expect(args.where["id"]).toEqual({ in: ["r1", "r2"] });
    expect(JSON.stringify(args.where)).toContain('"lte":50');
  });

  it("la relecture des fiches rejetées reprend EXACTEMENT le reviewedAt écrit", async () => {
    reviewFindMany.mockResolvedValueOnce([{ id: "r1" }]).mockResolvedValueOnce([{ id: "r1" }]);
    await bulkRejectReviews(50, 100);
    const ecrit = reviewUpdateMany.mock.calls[0]![0] as { data: { reviewedAt: Date } };
    const relu = reviewFindMany.mock.calls[1]![0] as { where: { reviewedAt: Date } };
    expect(relu.where.reviewedAt).toBe(ecrit.data.reviewedAt);
  });

  it("une fiche approuvée entre-temps garde son statut et son job : seuls les jobs des fiches rejetées sont annulés", async () => {
    reviewFindMany
      .mockResolvedValueOnce([{ id: "r1" }, { id: "r2" }])
      .mockResolvedValueOnce([{ id: "r1" }]);
    reviewUpdateMany.mockResolvedValue({ count: 1 });
    const res = await bulkRejectReviews(50, 100);
    const relecture = reviewFindMany.mock.calls[1]![0] as { where: Record<string, unknown> };
    expect(relecture.where["status"]).toBe("rejected");
    expect(relecture.where["reviewedBy"]).toBe("a-1");
    expect(relecture.where["reviewedAt"]).toBeInstanceOf(Date);
    const annul = jobUpdateMany.mock.calls[0]![0] as { where: unknown };
    expect(JSON.stringify(annul.where)).toContain('"r1"');
    expect(JSON.stringify(annul.where)).not.toContain('"r2"');
    expect(res).toEqual({ rejected: 1 });
  });

  it("le nombre renvoyé est le count de la mise à jour, pas le nombre de candidats", async () => {
    reviewFindMany
      .mockResolvedValueOnce([{ id: "r1" }, { id: "r2" }, { id: "r3" }])
      .mockResolvedValueOnce([{ id: "r2" }, { id: "r3" }]);
    reviewUpdateMany.mockResolvedValue({ count: 2 });
    expect((await bulkRejectReviews(50, 100)).rejected).toBe(2);
  });

  it("aucune fiche rejetée : rien n'est annulé, 0 renvoyé", async () => {
    reviewFindMany.mockResolvedValueOnce([{ id: "r1" }]);
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    expect((await bulkRejectReviews(50, 100)).rejected).toBe(0);
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });

  it("score égal au maximum : la fiche est rejetée (candidats cherchés avec lte)", async () => {
    reviewFindMany.mockResolvedValueOnce([{ id: "r1" }]).mockResolvedValueOnce([{ id: "r1" }]);
    await bulkRejectReviews(50, 100);
    const cherche = reviewFindMany.mock.calls[0]![0] as { where: { job: unknown } };
    expect(JSON.stringify(cherche.where.job)).toContain('"lte":50');
    expect(JSON.stringify(cherche.where.job)).not.toContain('"lt":50');
  });
});

describe("fiche déjà traitée (M7) — refus renvoyé, jamais levé", () => {
  it("approveReview", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    reviewFindUnique.mockResolvedValue({ status: "approved", job: { qualityScore: 80 } });
    expect(await approveReview("rev-1")).toEqual({ ok: false, message: MESSAGE });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("rejectReview", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    reviewFindUnique.mockResolvedValue({ status: "rejected" });
    expect(await rejectReview("rev-1", "notes suffisamment longues")).toEqual({
      ok: false,
      message: MESSAGE,
    });
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });

  it("requestEdits : fiche déjà traitée à la lecture", async () => {
    reviewFindUnique.mockResolvedValue({ jobId: "job-1", status: "approved", job: {} });
    expect(await requestEdits("rev-1", "commentaire suffisamment long")).toEqual({
      ok: false,
      message: MESSAGE,
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("promoteToTier1 : fiche rejetée", async () => {
    reviewFindUnique.mockResolvedValue({ jobId: "job-1", status: "rejected", job: {} });
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    expect(await promoteToTier1("rev-1")).toEqual({ ok: false, message: MESSAGE });
    expect(queueAdd).not.toHaveBeenCalled();
  });
});

describe("requestEdits (M7) — deux demandes simultanées", () => {
  beforeEach(() => jobUpdateMany.mockResolvedValue({ count: 1 }));

  it("l'écriture est un updateMany gardé sur status=pending, dans une transaction", async () => {
    await requestEdits("rev-1", "commentaire suffisamment long");
    expect(transaction.mock.calls[0]![0]).toBeTypeOf("function");
    const a = reviewUpdateMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(a.where).toMatchObject({ id: "rev-1", status: "pending" });
  });

  it("le perdant (count 0) ne met rien en file : un seul envoi", async () => {
    reviewUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const [a, b] = await Promise.all([
      requestEdits("rev-1", "commentaire suffisamment long"),
      requestEdits("rev-1", "commentaire suffisamment long"),
    ]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    expect([a, b].filter((r) => !r.ok)).toEqual([{ ok: false, message: MESSAGE }]);
    expect(queueAdd).toHaveBeenCalledTimes(1);
    expect(jobUpdateMany).toHaveBeenCalledTimes(1);
  });
});

describe("promoteToTier1 (M7) — état d'avant restauré à l'identique", () => {
  it("fiche approuvée, envoi en échec : tout revient à approved avec le relecteur d'origine", async () => {
    const avantLe = new Date("2026-12-01T10:00:00Z");
    const promuLe = new Date("2026-12-02T10:00:00Z");
    reviewFindUnique.mockResolvedValue({
      jobId: "job-1",
      status: "approved",
      reviewedBy: "relecteur-0",
      reviewedAt: avantLe,
      promotedToTier1At: promuLe,
      job: { status: "publishing", qualityScore: 80 },
    });
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    const promo = reviewUpdateMany.mock.calls[0]![0] as { data: { reviewedAt: Date } };
    const comp = reviewUpdateMany.mock.calls.at(-1)![0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(comp.where).toMatchObject({
      status: "promoted_t1",
      reviewedBy: "a-1",
      reviewedAt: promo.data.reviewedAt,
    });
    expect(comp.data).toEqual({
      status: "approved",
      reviewedBy: "relecteur-0",
      reviewedAt: avantLe,
      promotedToTier1At: promuLe,
    });
    expect(jobUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "job-1", status: "publishing" },
      data: { status: "publishing" },
    });
  });
});

describe("rejet unitaire — fiche et job dans une même transaction", () => {
  it("rejectReview écrit la fiche et annule le job dans UNE transaction interactive", async () => {
    await rejectReview("rev-1", "notes suffisamment longues");
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction.mock.calls[0]![0]).toBeTypeOf("function");
    expect(jobUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("fiche déjà décidée : le job n'est pas touché", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    expect(await rejectReview("rev-1", "notes suffisamment longues")).toEqual({
      ok: false,
      message: MESSAGE,
    });
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });
});

describe("promoteToTier1 — transaction, statut avant note, seuil rejoué, restauration gardée", () => {
  it("fiche et job passent dans UNE transaction interactive", async () => {
    await promoteToTier1("rev-1");
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction.mock.calls[0]![0]).toBeTypeOf("function");
    expect(jobUpdate).toHaveBeenCalledWith({
      where: { id: "job-1" },
      data: { status: "publishing" },
    });
  });

  it("le statut est contrôlé AVANT la note : fiche rejetée sous le seuil = « déjà traitée »", async () => {
    reviewFindUnique.mockResolvedValue({
      jobId: "job-1",
      status: "rejected",
      job: { status: "cancelled", qualityScore: 10 },
    });
    expect(await promoteToTier1("rev-1")).toEqual({ ok: false, message: MESSAGE });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("le seuil est rejoué dans le where de l'écriture atomique", async () => {
    await promoteToTier1("rev-1");
    const args = reviewUpdateMany.mock.calls[0]![0] as { where: { job?: unknown } };
    expect(JSON.stringify(args.where.job)).toContain('"qualityScore":null');
    expect(JSON.stringify(args.where.job)).toContain('"gte"');
  });

  it("note tombée sous le seuil entre la lecture et l'écriture : refus lisible, rien en file", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    reviewFindUnique
      .mockResolvedValueOnce({ jobId: "job-1", status: "pending", job: { qualityScore: 80 } })
      .mockResolvedValueOnce({ job: { qualityScore: 80 } }) // premier contrôle de note
      .mockResolvedValueOnce({ job: { status: "needs_review" } }) // job pas en réécriture
      .mockResolvedValueOnce({ job: {} }) // fait démenti (aucun)
      .mockResolvedValueOnce({ job: { qualityScore: 10 } }) // après l'échec de l'écriture
      .mockResolvedValueOnce({ status: "pending" });
    const res = await promoteToTier1("rev-1");
    expect(res.ok).toBe(false);
    expect(res).not.toEqual({ ok: false, message: MESSAGE });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("depuis « pending », envoi en échec : fiche remise en attente, job relu seulement s'il est « publishing »", async () => {
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    const comp = reviewUpdateMany.mock.calls.at(-1)![0] as { data: Record<string, unknown> };
    expect(comp.data).toMatchObject({ status: "pending", promotedToTier1At: null });
    expect(jobUpdateMany).toHaveBeenCalledWith({
      where: { id: "job-1", status: "publishing" },
      data: { status: "needs_review" },
    });
  });
});
