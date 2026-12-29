// Un article en attente de rallonge ne repart par AUCUN balayage ni reprise automatique.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const job = {
    id: "job-1",
    status: "needs_review",
    errorMessage: "Budget de l'article atteint.",
    outputJsonRaw: null,
    retryCount: 0,
    updatedAt: new Date(Date.now() - 24 * 3_600_000),
    createdAt: new Date(Date.now() - 24 * 3_600_000),
    contentType: "blog_article",
    inputPayload: {},
    idempotencyKey: "k",
    createdBy: null,
  };
  /** Le filtre de statut de la requête retient-il ce job ? (`OR` compris). */
  const retenu = (where: Record<string, unknown> = {}): boolean => {
    const or = where["OR"] as Array<Record<string, unknown>> | undefined;
    if (or && or.every((b) => "status" in b)) return or.some(retenu);
    const s = where["status"] as string | { in?: string[]; notIn?: string[] } | undefined;
    if (s === undefined) return true;
    if (typeof s === "string") return s === job.status;
    if (s.in) return s.in.includes(job.status);
    return !s.notIn?.includes(job.status);
  };
  const ecritures: unknown[] = [];
  const prisma = {
    contentGenJob: {
      findMany: vi.fn(async (a?: { where?: Record<string, unknown> }) =>
        retenu(a?.where) ? [job] : [],
      ),
      count: vi.fn(async () => 0),
      findUnique: vi.fn(async () => job),
      update: vi.fn(async (a: unknown) => ecritures.push(a)),
      updateMany: vi.fn(async (a: { where?: Record<string, unknown> }) => {
        if (!retenu(a.where)) return { count: 0 };
        ecritures.push(a);
        return { count: 1 };
      }),
    },
    reviewQueue: { createMany: vi.fn(async () => ({ count: 1 })), updateMany: vi.fn() },
    $transaction: vi.fn(async (f: (tx: unknown) => unknown): Promise<unknown> => f(prisma)),
  };
  return { job, prisma, ecritures };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u", email: "a@exemple.test", role: "super_admin" } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { deleteFailedJobs, retryAllFailed } from "@/server/actions/content-gen/jobs";
import { remettreEnFileReportes } from "@/server/content-gen/campaigns/reprise-reportes";
import { MOTIF_RALLONGE_EN_COURS } from "@/server/content-gen/queue/budget-article";
import {
  DEFAULT_RECOVERY_SETTINGS,
  drainFailedJobs,
  sweepNeedsReviewSansFiche,
  sweepStrandedQualityJobs,
  sweepStuckJobs,
} from "../backlog-recovery";

describe("article en attente de rallonge", () => {
  it("ni reprise des échecs, ni déblocage des figés, ni fiche : rien n'est enfilé ni réécrit", async () => {
    const add = vi.fn();
    const queue = { add, getJob: vi.fn(async () => null) } as never;
    await drainFailedJobs(queue, DEFAULT_RECOVERY_SETTINGS);
    await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);
    await sweepNeedsReviewSansFiche();
    expect(add).not.toHaveBeenCalled();
    expect(h.ecritures).toEqual([]);
    expect(h.prisma.reviewQueue.createMany).not.toHaveBeenCalled();
  });
});

describe("attente de budget et rallonge en cours : reprise de campagne et lots", () => {
  it.each(["Budget de l'article atteint.", MOTIF_RALLONGE_EN_COURS])(
    "%s : ni relancé, ni clos, ni effacé",
    async (motif) => {
      process.env["REDIS_URL"] = "redis://exemple.invalid:6379";
      h.job.errorMessage = motif;
      h.ecritures.length = 0;
      const add = vi.fn();
      const deleteMany = vi.fn();
      Object.assign(h.prisma.contentGenJob, { deleteMany });
      Object.assign(h.prisma, { article: { findMany: vi.fn(async () => []) } });
      const queue = { add, getJob: vi.fn(async () => null) } as never;
      await sweepStrandedQualityJobs(queue, DEFAULT_RECOVERY_SETTINGS, queue);
      expect(await remettreEnFileReportes("campagne-1")).toBe(0);
      expect(await retryAllFailed()).toMatchObject({ ok: true, count: 0 });
      expect(await deleteFailedJobs(0)).toMatchObject({ ok: true, count: 0 });
      expect(add).not.toHaveBeenCalled();
      expect(deleteMany).not.toHaveBeenCalled();
      expect(h.ecritures).toEqual([]);
    },
  );
});
