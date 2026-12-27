import { describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  contentGenJob: { updateMany: vi.fn(async () => ({ count: 1 })) },
  reviewQueue: { upsert: vi.fn(async () => ({})), updateMany: vi.fn(async () => ({ count: 1 })) },
  $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/redis", () => ({ redis: { eval: vi.fn() } }));

import { reprendreEnAvalChaine } from "@/server/content-gen/chaine/branchement/execution-io";

describe("reprise en aval d'un article « à relire »", () => {
  it("une approbation antérieure à l'exécution repasse en attente, même signée", async () => {
    const jeton = new Date("2026-12-01T10:00:00Z");
    await reprendreEnAvalChaine("job-1", "a_relire", "failed", jeton);
    expect(prismaMock.reviewQueue.updateMany).toHaveBeenCalledWith({
      where: {
        jobId: "job-1",
        status: { in: ["approved", "promoted_t1"] },
        reviewedAt: { lt: jeton },
      },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
  });
});
