/** Le journal des générations se filtre par période (date de création, fin incluse). */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { findMany: m.findMany, count: m.count } },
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

import { listJobs } from "../jobs";

beforeEach(() => {
  m.findMany.mockReset().mockResolvedValue([]);
  m.count.mockReset().mockResolvedValue(0);
});

describe("listJobs — période", () => {
  it("borne createdAt sur [début, lendemain de la fin[", async () => {
    await listJobs({ dateDebut: "2026-12-01", dateFin: "2026-12-15" });
    const where = (m.findMany.mock.calls[0]![0] as { where: { createdAt: Record<string, Date> } })
      .where;
    expect(where.createdAt["gte"]!.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(where.createdAt["lt"]!.toISOString()).toBe("2026-12-15T23:00:00.000Z");
  });

  it("sans période, aucun filtre de date", async () => {
    await listJobs({});
    const where = (m.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }).where;
    expect(where).not.toHaveProperty("createdAt");
  });
});
