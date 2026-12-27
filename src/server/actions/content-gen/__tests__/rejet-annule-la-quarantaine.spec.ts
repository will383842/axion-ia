/** Rejeter la fiche d'un job en quarantaine annule ce job (rejet seul et rejet groupé). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ statut: "quarantined_critical" }));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    reviewQueue: {
      updateMany: async () => ({ count: 1 }),
      // Candidates, puis fiches réellement rejetées.
      findMany: async () => [{ id: "r1" }],
      findUnique: async () => ({ jobId: "job-1" }),
    },
    contentGenJob: {
      // Le statut n'est changé que s'il figure dans la condition de l'écriture.
      updateMany: async (a: { where: { status: { in: string[] } }; data: { status: string } }) => {
        if (!a.where.status.in.includes(h.statut)) return { count: 0 };
        h.statut = a.data.status;
        return { count: 1 };
      },
      findMany: async () => [],
    },
    contentIntention: { updateMany: async () => ({ count: 0 }) },
    $transaction: async (fn: (tx: unknown) => unknown): Promise<unknown> => fn(prisma),
  };
  return { prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({ add: vi.fn(), getJob: async () => null })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { bulkRejectReviews, rejectReview } from "../review";

beforeEach(() => {
  h.statut = "quarantined_critical";
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("rejet d'une fiche en quarantaine", () => {
  it("rejet seul : le job est annulé", async () => {
    await expect(rejectReview("r1", "Hors sujet.")).resolves.toEqual({ ok: true });
    expect(h.statut).toBe("cancelled");
  });

  it("rejet groupé : le job est annulé", async () => {
    await expect(bulkRejectReviews(50)).resolves.toEqual({ rejected: 1 });
    expect(h.statut).toBe("cancelled");
  });
});
