/**
 * Campagne en pause, annulée ou archivée : la relance (seule et en lot) et la demande de
 * modifications refusent AVANT toute écriture et tout effacement de brouillon.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  jobCount: vi.fn(),
  jobFindMany: vi.fn(),
  jobFindUnique: vi.fn(),
  jobUpdateMany: vi.fn(async (_a: unknown) => ({ count: 1 })),
  ficheFindUnique: vi.fn(),
  transaction: vi.fn(),
  requeue: vi.fn(async (..._a: unknown[]) => true),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      count: (a: unknown) => m.jobCount(a),
      findMany: (a: unknown) => m.jobFindMany(a),
      findUnique: (a: unknown) => m.jobFindUnique(a),
      updateMany: (a: unknown) => m.jobUpdateMany(a),
    },
    reviewQueue: { findUnique: (a: unknown) => m.ficheFindUnique(a) },
    $transaction: (fn: unknown) => m.transaction(fn),
  },
}));
vi.mock("@/server/content-gen/recovery/backlog-recovery", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/recovery/backlog-recovery")>()),
  requeueContentGenJob: (...a: unknown[]) => m.requeue(...a),
}));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u", email: "a@example.test", role: "super_admin" }),
  requireSuperAdmin: async () => ({ userId: "u", email: "a@example.test", role: "super_admin" }),
}));
vi.mock("bullmq", async (orig) => {
  const actual = await orig<typeof import("bullmq")>();
  return { ...actual, Queue: vi.fn(() => ({ add: vi.fn(), getJob: vi.fn() })) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import {
  JOB_HORS_CAMPAGNE_ARRETEE,
  MESSAGE_CAMPAGNE_EN_PAUSE,
  MESSAGE_CAMPAGNE_FERMEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import { retryAllFailed, retryJob } from "../jobs";
import { requestEdits } from "../review";

const ID = "3f1c2b9e-6a4d-4c8e-9b1a-2d3e4f5a6b7c";
const CAMPAGNES = [
  ["en pause", { status: "paused", archivedAt: null }, MESSAGE_CAMPAGNE_EN_PAUSE],
  ["annulée", { status: "cancelled", archivedAt: null }, MESSAGE_CAMPAGNE_FERMEE],
  ["archivée", { status: "paused", archivedAt: new Date() }, MESSAGE_CAMPAGNE_FERMEE],
] as const;

beforeEach(() => {
  vi.clearAllMocks();
  process.env["REDIS_URL"] = "redis://stub.invalid:6379";
});

describe.each(CAMPAGNES)("campagne %s", (_nom, campaign, message) => {
  it("relance seule : refusée, brouillon gardé", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: ID,
      idempotencyKey: "cle",
      status: "failed",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload: {},
      retryCount: 0,
      outputJsonRaw: { title: "T", bodyHtml: "<p>x</p>" },
      campaign,
    });
    expect(await retryJob(ID)).toEqual({ ok: false, message });
    expect(m.requeue).not.toHaveBeenCalled();
    expect(m.jobUpdateMany).not.toHaveBeenCalled();
  });

  it("demande de modifications : refusée avant toute écriture", async () => {
    m.ficheFindUnique.mockResolvedValue({ jobId: ID, status: "pending", job: { campaign } });
    const r = await requestEdits(ID, "Raccourcir nettement l'introduction.");
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining(message) });
    expect(m.transaction).not.toHaveBeenCalled();
  });
});

describe("relance en lot", () => {
  it("écarte les campagnes arrêtées dans la requête et dit combien", async () => {
    m.jobCount.mockImplementation(async (a: { where: { campaign?: { is: object } } }) =>
      a.where.campaign && "OR" in a.where.campaign.is ? 2 : 3,
    );
    m.jobFindMany.mockResolvedValue([]);
    const r = await retryAllFailed();
    // La dernière lecture est celle des jobs à relancer (la première cherche les détachés).
    expect(m.jobFindMany.mock.calls.at(-1)![0].where).toMatchObject(JOB_HORS_CAMPAGNE_ARRETEE);
    expect(r).toMatchObject({
      ok: true,
      count: 0,
      message: expect.stringContaining("2 échec(s) ignoré(s) : leur campagne est annulée"),
    });
    expect(r.message).toContain("3 échec(s) ignoré(s) : leur campagne est en pause");
  });
});
