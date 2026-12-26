import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewUpdateMany = vi.fn();
const reviewFindUnique = vi.fn();
const reviewFindMany = vi.fn();
const jobUpdate = vi.fn();
const jobUpdateMany = vi.fn();
const queueAdd = vi.fn();
const sentry = vi.fn();
const activityLog = vi.fn();

import { avecCorps, avecCorpsListe } from "./corps-neutre";

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@sentry/nextjs", () => ({ captureException: (...a: unknown[]) => sentry(...a) }));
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
    // La transaction rejoue le rappel sur les mêmes doubles : les écritures restent observables.
    $transaction: (fn: (tx: unknown) => unknown) => fn(prisma),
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

import { approveReview, bulkApproveReviews, promoteToTier1 } from "../review";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  reviewFindUnique.mockResolvedValue({ jobId: "job-1" });
  jobUpdate.mockResolvedValue({});
  jobUpdateMany.mockResolvedValue({ count: 1 });
  queueAdd.mockResolvedValue({});
});

describe("promoteToTier1 — compensation gardée", () => {
  it("garde reviewedAt, avec la même valeur que la promotion", async () => {
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    const promo = reviewUpdateMany.mock.calls[0]![0] as { data: { reviewedAt: Date } };
    const comp = reviewUpdateMany.mock.calls.at(-1)![0] as { where: { reviewedAt?: Date } };
    expect(comp.where.reviewedAt).toBe(promo.data.reviewedAt);
  });

  it("aucune ligne changée (fiche re-promue entre-temps) : le job reste tel quel", async () => {
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    reviewUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    expect(jobUpdate).toHaveBeenCalledTimes(1); // « publishing » seulement, jamais « needs_review »
    expect(jobUpdateMany).not.toHaveBeenCalled();
    expect(jobUpdate).not.toHaveBeenCalledWith({
      where: { id: "job-1" },
      data: { status: "needs_review" },
    });
  });
});

describe("bulkApproveReviews — Redis indisponible", () => {
  const fiches = ["r1", "r2", "r3", "r4"].map((id) => ({ id, job: { id: `j-${id}` } }));

  it("s'arrête à la première erreur redis_delai et compte le reste en échec", async () => {
    reviewFindMany.mockResolvedValue(fiches);
    queueAdd.mockRejectedValue(new Error("redis_delai : add sans réponse en 8000 ms"));
    const r = await bulkApproveReviews(75, 50);
    expect(r.approved).toBe(0);
    expect(queueAdd).toHaveBeenCalledTimes(1);
    const journal = activityLog.mock.calls[0]![0] as { changes: Record<string, unknown> };
    expect(journal.changes).toMatchObject({ failed: 4, selected: 4, arretRedis: true });
  });

  it("n'envoie pas deux fois la même erreur à Sentry", async () => {
    reviewFindMany.mockResolvedValue(fiches.slice(0, 1));
    queueAdd.mockRejectedValue(new Error("redis_delai : add sans réponse en 8000 ms"));
    await bulkApproveReviews(75, 50);
    const redis = sentry.mock.calls.filter(
      (c) => (c[0] as Error).message === "redis_delai : add sans réponse en 8000 ms",
    );
    expect(redis).toHaveLength(1);
    // l'enveloppe publication_non_enfilee n'est pas renvoyée non plus
    expect(
      sentry.mock.calls.filter((c) => (c[0] as Error).message === "publication_non_enfilee"),
    ).toHaveLength(0);
  });

  it("une autre erreur ne coupe pas le lot", async () => {
    reviewFindMany.mockResolvedValue(fiches.slice(0, 3));
    queueAdd.mockRejectedValueOnce(new Error("boum")).mockResolvedValue({});
    const r = await bulkApproveReviews(75, 50);
    expect(r.approved).toBe(2);
  });
});

describe("approveReview — une seule alerte Sentry", () => {
  it("envoi raté : l'erreur d'origine est signalée une fois, l'enveloppe jamais", async () => {
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    await expect(approveReview("rev-1")).rejects.toThrow("publication_non_enfilee");
    expect(sentry).toHaveBeenCalledTimes(1);
    expect((sentry.mock.calls[0]![0] as Error).message).toBe("redis down");
  });
});
