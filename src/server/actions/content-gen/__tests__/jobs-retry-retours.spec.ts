/** Lot E2 — `retryJob` renvoie « déjà en cours » (refus) et `{ ok: true }` (succès) sans lever. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findUnique: vi.fn(), requeue: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findUnique: m.findUnique } } }));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u", email: "a@example.test", role: "admin" }),
  requireSuperAdmin: async () => ({ userId: "u", email: "a@example.test", role: "super_admin" }),
}));
vi.mock("bullmq", async (orig) => {
  const actual = await orig<typeof import("bullmq")>();
  return { ...actual, Queue: vi.fn(() => ({ add: vi.fn(), getJob: vi.fn() })) };
});
vi.mock("@/server/content-gen/recovery/backlog-recovery", async (orig) => {
  const actual = await orig<typeof import("@/server/content-gen/recovery/backlog-recovery")>();
  return { ...actual, requeueContentGenJob: m.requeue };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { retryJob } from "../jobs";

const ID = "ckabcdefghijklmnopqrstuvw";

beforeEach(() => {
  m.findUnique.mockReset();
  m.requeue.mockReset();
  process.env["REDIS_URL"] = "redis://stub.invalid:6379";
  m.findUnique.mockResolvedValue({
    id: ID,
    idempotencyKey: "manuel:1",
    status: "failed",
    contentType: "blog_from_title",
    targetSearchIntent: "informational",
    inputPayload: {},
    retryCount: 0,
  });
});

describe("retryJob : retours", () => {
  it("génération déjà en cours : refus renvoyé, rien n'est levé", async () => {
    m.requeue.mockResolvedValue(false);
    await expect(retryJob(ID)).resolves.toEqual({
      ok: false,
      message:
        "Relance impossible : la génération est déjà en cours, ou son état n'a pas pu être relu. La relance n'a pas eu lieu (le brouillon a pu être effacé), réessayez.",
    });
  });

  it("relance acceptée : { ok: true }", async () => {
    m.requeue.mockResolvedValue(true);
    await expect(retryJob(ID)).resolves.toEqual({ ok: true });
    expect(m.requeue).toHaveBeenCalledTimes(1);
  });
});
