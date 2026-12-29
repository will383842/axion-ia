/** Un article de chaîne terminé n'est jamais effacé ni repayé par une relance : il est relu. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(async (_a: unknown) => ({ count: 1 })),
  upsert: vi.fn(async (_a: unknown) => ({})),
  requeue: vi.fn(async (..._a: unknown[]) => true),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    contentGenJob: {
      count: async () => 0,
      findMany: m.findMany,
      findUnique: m.findUnique,
      updateMany: m.updateMany,
    },
    reviewQueue: { upsert: m.upsert },
    $transaction: async (fn: (t: unknown) => unknown) => fn(prisma),
  };
  return { prisma };
});
vi.mock("@/server/content-gen/recovery/backlog-recovery", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/recovery/backlog-recovery")>()),
  requeueContentGenJob: (...a: unknown[]) => m.requeue(...a),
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

const ID = "3f1c2b9e-6a4d-4c8e-9b1a-2d3e4f5a6b7c";
const ligne = (outputJsonRaw: unknown) => ({
  id: ID,
  idempotencyKey: "cle",
  status: "failed",
  contentType: "blog_article",
  targetSearchIntent: "informational",
  inputPayload: {},
  retryCount: 0,
  outputJsonRaw,
});
const ARTICLE = { title: "T", bodyHtml: "<p>x</p>", chaine: { issue: "a_relire" } };

beforeEach(() => {
  vi.clearAllMocks();
  process.env["REDIS_URL"] = "redis://stub.invalid:6379";
});

const remisEnRelecture = () => {
  expect(m.requeue).not.toHaveBeenCalled();
  expect(m.updateMany).toHaveBeenCalledWith({
    where: { id: ID, status: "failed" },
    data: expect.objectContaining({ status: "needs_review" }),
  });
  expect(m.upsert).toHaveBeenCalledWith({
    where: { jobId: ID },
    create: { jobId: ID, status: "pending" },
    update: { status: "pending", reviewedBy: null, reviewedAt: null },
  });
};

describe("relance d'un article de chaîne terminé", () => {
  it("« Tout relancer » : remis en relecture, pas régénéré, et dit", async () => {
    m.findMany.mockResolvedValue([ligne(ARTICLE)]);
    const r = await retryAllFailed();
    expect(r).toMatchObject({ ok: true, count: 0, message: expect.stringContaining("relecture") });
    remisEnRelecture();
  });

  it("« Réessayer » : même chose", async () => {
    m.findUnique.mockResolvedValue(ligne(ARTICLE));
    const r = await retryJob(ID);
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("relecture") });
    remisEnRelecture();
  });

  it("sans article terminé : relance normale", async () => {
    m.findMany.mockResolvedValue([ligne({ chaine: { issue: "a_trancher" } })]);
    expect(await retryAllFailed()).toMatchObject({ ok: true, count: 1 });
    expect(m.requeue).toHaveBeenCalledTimes(1);
  });
});
