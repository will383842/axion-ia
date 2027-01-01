/** Les sujets du plan 365 ne se rejouent jamais en rafale ni à l'unité par les écrans génériques. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      count: async () => 0,
      findMany: m.findMany,
      findUnique: m.findUnique,
      update: m.update,
      updateMany: m.updateMany,
    },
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

import { cancelJob, retryAllFailed, retryJob } from "../jobs";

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

  const JOB = {
    id: "j1",
    idempotencyKey: "plan365:v1:C002",
    status: "failed",
    contentType: "blog_from_title",
    targetSearchIntent: "informational",
    inputPayload: {},
    retryCount: 0,
  };

  it("le rejeu à l'unité d'un job du plan est refusé (renvoyé) et renvoie vers Réglages, Rythme", async () => {
    m.findUnique.mockResolvedValue(JOB);
    const r = await retryJob("ckabcdefghijklmnopqrstuvw");
    expect(r).toEqual({
      ok: false,
      message: "Ce sujet se relance depuis Réglages, Rythme (sujets bloqués).",
    });
    expect(m.update).not.toHaveBeenCalled();
  });

  it.each([
    ["porteur", { idempotencyKey: "porteur:x" }],
    ["essai", { idempotencyKey: "essai-claude-1" }],
    ["landing", { idempotencyKey: "k", contentType: "landing_ville" }],
    ["statut", { idempotencyKey: "k", status: "published" }],
  ])("refus « %s » renvoyé, en français, sans code technique", async (_n, over) => {
    m.findUnique.mockResolvedValue({ ...JOB, ...over });
    const r = await retryJob("ckabcdefghijklmnopqrstuvw");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).not.toMatch(/_non_|_refuse_|[a-z]+_[a-z]+ :/);
  });

  it("job introuvable : refus renvoyé", async () => {
    m.findUnique.mockResolvedValue(null);
    const r = await retryJob("ckabcdefghijklmnopqrstuvw");
    expect(r.ok).toBe(false);
  });

  it("annuler un job déjà terminé : refus renvoyé, rien n'est levé", async () => {
    m.updateMany.mockResolvedValue({ count: 0 });
    const r = await cancelJob("ckabcdefghijklmnopqrstuvw");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).not.toMatch(/annulation_refusee/);
  });

  it("annuler un job en cours : ok", async () => {
    m.updateMany.mockResolvedValue({ count: 1 });
    expect(await cancelJob("ckabcdefghijklmnopqrstuvw")).toEqual({ ok: true });
  });
});
