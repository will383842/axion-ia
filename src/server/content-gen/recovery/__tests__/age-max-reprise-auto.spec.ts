/**
 * Âge maximal de la reprise AUTOMATIQUE des échecs (`AGE_MAX_REPRISE_AUTO_JOURS`).
 *
 * Défaut couvert : `drainFailedJobs` relançait chaque jour de très vieux échecs
 * (articles de juillet), refusés à nouveau par le contrôle qualité — dépense
 * inutile et alerte « Taux de rejet ». Le mock de table HONORE `where.createdAt`,
 * donc un test rougit si la borne disparaît de la requête.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const findManyMock = vi.fn();
const countMock = vi.fn();
const updateMock = vi.fn();

vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    contentGenJob: {
      findMany: (args: unknown) => findManyMock(args),
      count: (args: unknown) => countMock(args),
      findUnique: async (a: { select?: { status?: boolean } }) =>
        a.select?.status ? { status: "failed", errorMessage: null, inputPayload: {} } : null,
      update: (args: unknown) => updateMock(args),
      updateMany: (args: unknown) => updateMock(args),
    },
    reviewQueue: { updateMany: async () => ({ count: 0 }) },
  };
  prisma["$transaction"] = async (fn: (tx: unknown) => unknown) => fn(prisma);
  return { prisma };
});

import {
  AGE_MAX_REPRISE_AUTO_JOURS,
  DEFAULT_RECOVERY_SETTINGS,
  drainFailedJobs,
  requeueContentGenJob,
} from "../backlog-recovery";

const MS_JOUR = 24 * 60 * 60 * 1000;
const TRANSIENT = "OpenAI rate limited: 429 You have no credits remaining.";

function jobAgeDe(id: string, jours: number) {
  return {
    id,
    createdAt: new Date(Date.now() - jours * MS_JOUR),
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: { slotIndex: 1 },
    retryCount: 0,
    errorMessage: TRANSIENT,
  };
}

function makeQueue() {
  const addMock = vi.fn().mockResolvedValue({ id: "bull-1" });
  return { queue: { getJob: vi.fn().mockResolvedValue(null), add: addMock } as never, addMock };
}

/** Table qui applique la borne `createdAt.gte` de la requête, comme la base. */
function servirTable(lignes: ReadonlyArray<ReturnType<typeof jobAgeDe>>) {
  findManyMock.mockImplementation(
    (args: { where?: { createdAt?: { gte?: Date } }; skip?: number; take?: number }) => {
      const borne = args.where?.createdAt?.gte;
      const visibles = lignes.filter((l) => (borne ? l.createdAt >= borne : true));
      return Promise.resolve(visibles.slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? 100)));
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  updateMock.mockResolvedValue({ count: 1 });
  countMock.mockResolvedValue(0);
});

describe("reprise automatique : âge maximal des échecs", () => {
  it("la constante vaut 30 jours", () => {
    expect(AGE_MAX_REPRISE_AUTO_JOURS).toBe(30);
  });

  it("un échec de 31 jours n'est PAS relancé, un de 29 jours l'est", async () => {
    servirTable([jobAgeDe("vieux-31", 31), jobAgeDe("recent-29", 29)]);
    const { queue, addMock } = makeQueue();

    const outcome = await drainFailedJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    const relances = addMock.mock.calls.map(
      (c) => (c[1] as { contentGenJobId: string }).contentGenJobId,
    );
    expect(relances).toEqual(["recent-29"]);
    expect(outcome.requeued).toBe(1);
  });

  it("la requête porte une borne createdAt ≈ maintenant − 30 jours, calculée une seule fois", async () => {
    // 150 vieux permanents forcent plusieurs pages : la borne doit rester identique.
    const permanent = (i: number) => ({
      ...jobAgeDe(`perm-${i}`, 2),
      errorMessage: "blog-article: plan invalide après 2 tentatives",
    });
    servirTable(Array.from({ length: 150 }, (_, i) => permanent(i)));
    const { queue } = makeQueue();
    const avant = Date.now();

    await drainFailedJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    const bornes = findManyMock.mock.calls.map(
      (c) => (c[0] as { where: { createdAt: { gte: Date } } }).where.createdAt.gte,
    );
    expect(bornes.length).toBeGreaterThan(1);
    expect(new Set(bornes.map((b) => b.getTime())).size).toBe(1);
    const ecart = avant - AGE_MAX_REPRISE_AUTO_JOURS * MS_JOUR - bornes[0]!.getTime();
    expect(Math.abs(ecart)).toBeLessThan(5_000);
  });

  it("la relance MANUELLE d'un très vieux job reste acceptée", async () => {
    const { queue, addMock } = makeQueue();
    const vieux = jobAgeDe("vieux-200", 200);

    const ok = await requeueContentGenJob(queue, { ...vieux, status: "failed" });

    expect(ok).toBe(true);
    expect(addMock).toHaveBeenCalledTimes(1);
  });
});
