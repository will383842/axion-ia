/**
 * AUD-L35c — rejeter une fiche libère le sujet réservé par son job ; demander des modifications
 * ne libère rien ; une panne à la libération ne défait pas le rejet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewUpdateMany = vi.fn();
const reviewFindUnique = vi.fn();
const reviewFindMany = vi.fn();
const jobFindMany = vi.fn();
const jobUpdateMany = vi.fn();
const intentionUpdateMany = vi.fn();
let dansTransaction = false;
let liberationDansTransaction = false;

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    factCheckClaim: { findMany: async () => [] },
    reviewQueue: {
      updateMany: (a: unknown) => reviewUpdateMany(a),
      findUnique: (a: unknown) => reviewFindUnique(a),
      findMany: (a: unknown) => reviewFindMany(a),
    },
    contentGenJob: {
      update: async () => ({}),
      updateMany: (a: unknown) => jobUpdateMany(a),
      findMany: (a: unknown) => jobFindMany(a),
    },
    contentIntention: { updateMany: (a: unknown) => intentionUpdateMany(a) },
    contentGenConfig: { findUnique: async () => null },
    $transaction: async (ops: unknown) => {
      dansTransaction = true;
      try {
        if (typeof ops === "function") return await (ops as (t: unknown) => unknown)(prisma);
        return await Promise.all(ops as unknown[]);
      } finally {
        dansTransaction = false;
      }
    },
  };
  return { prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: async () => ({}),
    getJob: async () => null,
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { bulkRejectReviews, rejectReview, requestEdits } from "../review";

beforeEach(() => {
  vi.clearAllMocks();
  liberationDansTransaction = false;
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/db");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  authMock.mockResolvedValue({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  reviewFindUnique.mockResolvedValue({
    jobId: "job-1",
    status: "pending",
    job: { status: "needs_review", qualityScore: 80, qualityImprovementAttempts: 0 },
  });
  reviewFindMany.mockResolvedValue([]);
  jobUpdateMany.mockResolvedValue({ count: 1 });
  jobFindMany.mockResolvedValue([{ id: "job-1" }]);
  intentionUpdateMany.mockImplementation(async () => {
    liberationDansTransaction ||= dansTransaction;
    return { count: 1 };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("rejet d'une fiche", () => {
  it("libère, après la transaction, la réservation du job", async () => {
    await expect(rejectReview("r1", "Hors sujet.")).resolves.toEqual({ ok: true });
    expect(intentionUpdateMany).toHaveBeenCalledWith({
      where: { etat: "reservee", source: { in: ["porte:job-1"] } },
      data: { etat: "libre" },
    });
    expect(liberationDansTransaction).toBe(false);
  });

  it("fiche déjà traitée : aucune libération", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    await rejectReview("r1", "Hors sujet.");
    expect(jobFindMany).not.toHaveBeenCalled();
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });

  it("panne à la libération : le rejet reste réussi", async () => {
    intentionUpdateMany.mockRejectedValue(new Error("base coupée"));
    await expect(rejectReview("r1", "Hors sujet.")).resolves.toEqual({ ok: true });
    expect(intentionUpdateMany).toHaveBeenCalled();
  });
});

describe("rejet en masse", () => {
  it("ne libère que les jobs des fiches réellement rejetées", async () => {
    reviewFindMany
      .mockResolvedValueOnce([{ id: "r1" }, { id: "r2" }])
      .mockResolvedValueOnce([{ id: "r1" }]);
    await expect(bulkRejectReviews(50, 100)).resolves.toEqual({ rejected: 1 });
    const lecture = jobFindMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(lecture.where["reviewQueue"]).toEqual({ id: { in: ["r1"] } });
    expect(intentionUpdateMany).toHaveBeenCalledTimes(1);
    expect(liberationDansTransaction).toBe(false);
  });

  it("aucune fiche rejetée : aucune libération", async () => {
    reviewFindMany.mockResolvedValueOnce([{ id: "r1" }]);
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    await expect(bulkRejectReviews(50, 100)).resolves.toEqual({ rejected: 0 });
    expect(jobFindMany).not.toHaveBeenCalled();
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });
});

describe("demande de modifications", () => {
  it("ne libère rien", async () => {
    await requestEdits("r1", "Préciser le public visé.");
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });
});
