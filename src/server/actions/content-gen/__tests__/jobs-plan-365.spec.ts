/** Les sujets du plan 365 ne se rejouent jamais en rafale ni à l'unité par les écrans génériques. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: m.findMany, findUnique: m.findUnique, update: m.update },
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

import { retryAllFailed, retryJob } from "../jobs";

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  process.env["REDIS_URL"] = "redis://stub.invalid:6379";
});

describe("jobs génériques et plan 365", () => {
  it("« Relancer tous les échecs » exclut les jobs plan365: dès la requête", async () => {
    m.findMany.mockResolvedValue([]);
    await retryAllFailed();
    const where = (m.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }).where;
    expect(where.NOT).toEqual({ idempotencyKey: { startsWith: "plan365:v1:" } });
    expect(where.status).toBe("failed");
  });

  it("le rejeu à l'unité d'un job du plan est refusé et renvoie vers l'écran Plan 365", async () => {
    m.findUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C002",
      status: "failed",
      contentType: "blog_from_title",
      targetSearchIntent: "informational",
      inputPayload: {},
      retryCount: 0,
    });
    await expect(retryJob("ckabcdefghijklmnopqrstuvw")).rejects.toThrow(/Plan 365/);
    expect(m.update).not.toHaveBeenCalled();
  });
});
