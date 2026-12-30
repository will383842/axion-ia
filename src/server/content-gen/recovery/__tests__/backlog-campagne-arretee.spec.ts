/**
 * Campagne arrêtée : le balayage, la reprise des échecs et la boucle qualité l'écartent dans la
 * REQUÊTE, et un article remis en file après une pause reste compté dans le plafond du jour.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(async (_a: unknown) => [] as unknown[]),
  updateMany: vi.fn(async (_a: unknown) => ({ count: 1 })),
}));

vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    contentGenJob: {
      findMany: (a: unknown) => m.findMany(a),
      count: async () => 0,
      findUnique: async () => null,
      updateMany: (a: unknown) => m.updateMany(a),
    },
    reviewQueue: { updateMany: async () => ({ count: 0 }) },
  };
  prisma["$transaction"] = async (fn: (tx: unknown) => unknown) => fn(prisma);
  return { prisma };
});

import {
  JOB_HORS_CAMPAGNE_ARRETEE,
  MOTIF_CAMPAGNE_ARRETEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import {
  DEFAULT_RECOVERY_SETTINGS,
  drainFailedJobs,
  requeueContentGenJob,
  sweepStrandedQualityJobs,
  sweepStuckJobs,
} from "../backlog-recovery";

const queue = { getJob: async () => null, add: async () => ({}) } as never;
const where = () => (m.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }).where;
const job = (extra: Record<string, unknown>) => ({
  id: "j1",
  contentType: "blog_article",
  targetSearchIntent: "informational",
  inputPayload: {},
  retryCount: 0,
  ...extra,
});
const ecrit = () =>
  (m.updateMany.mock.calls[0]![0] as { data: { retryCount?: unknown } }).data.retryCount;

beforeEach(() => vi.clearAllMocks());

describe("requêtes de reprise : les campagnes arrêtées sont écartées", () => {
  it("le filtre écarte la pause, l'annulation et l'archive, et garde les jobs sans campagne", () => {
    expect(JOB_HORS_CAMPAGNE_ARRETEE).toEqual({
      OR: [
        { campaignId: null },
        { campaign: { is: { status: { notIn: ["paused", "cancelled"] }, archivedAt: null } } },
      ],
    });
  });

  it("balayage des jobs figés", async () => {
    await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);
    expect(where()).toMatchObject(JOB_HORS_CAMPAGNE_ARRETEE);
  });

  it("reprise des échecs", async () => {
    await drainFailedJobs(queue, DEFAULT_RECOVERY_SETTINGS);
    expect(where()).toMatchObject(JOB_HORS_CAMPAGNE_ARRETEE);
  });

  it("réinjection dans la boucle qualité", async () => {
    await sweepStrandedQualityJobs(queue, DEFAULT_RECOVERY_SETTINGS);
    expect(where()).toMatchObject(JOB_HORS_CAMPAGNE_ARRETEE);
  });
});

describe("remise en file après une pause : comptée, sans additionner les cycles", () => {
  it.each([
    [0, 1],
    [1, 1],
    [3, 3],
  ])("retryCount %i devient %i", async (avant, apres) => {
    await requeueContentGenJob(
      queue,
      job({ retryCount: avant, errorMessage: MOTIF_CAMPAGNE_ARRETEE }),
    );
    expect(ecrit()).toBe(apres);
  });

  it("sans motif de pause : un essai de plus, comme avant", async () => {
    await requeueContentGenJob(queue, job({ errorMessage: "429" }));
    expect(ecrit()).toEqual({ increment: 1 });
  });
});
