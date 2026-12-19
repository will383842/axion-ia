// @vitest-environment node
/** Annulation depuis la console : retire aussi la régénération de la boucle qualité en file. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { removeGen, removeImprove, getJob, jobUpdateMany, jobFindUnique } = vi.hoisted(() => {
  const removeGen = vi.fn().mockResolvedValue(undefined);
  const removeImprove = vi.fn().mockResolvedValue(undefined);
  return {
    removeGen,
    removeImprove,
    getJob: vi.fn(async (id: string) =>
      id === "gen-job-1"
        ? { remove: removeGen }
        : id === "content-gen-improve-1-job-1"
          ? { getState: async () => "delayed", remove: removeImprove }
          : null,
    ),
    jobUpdateMany: vi.fn().mockResolvedValue({ count: 1 }),
    jobFindUnique: vi.fn().mockResolvedValue({ qualityImprovementAttempts: 1 }),
  };
});

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  Queue: vi.fn(() => ({ getJob })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { updateMany: jobUpdateMany, findUnique: jobFindUnique } },
}));
vi.mock("../_auth", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ user: { id: "u" } }),
  requireSuperAdmin: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

import { cancelJob } from "../jobs";

describe("cancelJob", () => {
  beforeEach(() => {
    process.env.REDIS_URL = "redis://test:6379";
    removeGen.mockClear();
    removeImprove.mockClear();
  });

  it("retire l'entrée de génération ET la régénération de la boucle qualité", async () => {
    await cancelJob("job-1");
    expect(removeGen).toHaveBeenCalledOnce();
    expect(removeImprove).toHaveBeenCalledOnce();
  });
});
