/**
 * Relecture 1c de L6a : le balayage des jobs figés ne régénère ni ne ferme JAMAIS un dépôt manuel.
 * Tâche `chaine-relecture-<id>` vivante = en vol ; sinon le dépôt part en relecture humaine.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const findManyMock = vi.fn();
const replierMock = vi.fn(async () => true);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findMany: (a: unknown) => findManyMock(a),
      count: vi.fn(),
      update: vi.fn(),
    },
  },
}));
vi.mock("../../chaine/branchement/repli-depot-io", () => ({
  idTacheRelecture: (id: string) => `chaine-relecture-${id}`,
  replierEnRelectureHumaine: (...a: unknown[]) =>
    (replierMock as (...x: unknown[]) => unknown)(...a),
}));

import { DEFAULT_RECOVERY_SETTINGS, sweepStuckJobs } from "../backlog-recovery";

const depot = (o: Record<string, unknown> = {}) => ({
  id: "dep-1",
  contentType: "blog_from_title",
  targetSearchIntent: "informational",
  inputPayload: { plan365: { id: "E01" } },
  retryCount: 0,
  status: "running_qa",
  idempotencyKey: "plan365:v1:E01",
  createdBy: "depot-manuel",
  ...o,
});

function file(etat: string | null) {
  const add = vi.fn();
  const getJob = vi.fn(async () =>
    etat === null ? null : { getState: async () => etat, remove: vi.fn() },
  );
  return { queue: { getJob, add } as never, add, getJob };
}

beforeEach(() => vi.clearAllMocks());

describe("sweepStuckJobs : dépôt manuel", () => {
  it("tâche de relecture vivante (waiting, active, delayed) : en vol, rien n'est touché", async () => {
    for (const etat of ["waiting", "active", "delayed", "prioritized"]) {
      findManyMock.mockResolvedValue([depot()]);
      const { queue, add, getJob } = file(etat);
      const r = await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS, 5);
      expect(getJob).toHaveBeenCalledWith("chaine-relecture-dep-1");
      expect(replierMock).not.toHaveBeenCalled();
      expect(add).not.toHaveBeenCalled();
      expect(r.closed).toBe(0);
    }
  });

  it("aucune tâche (ou terminée) : le dépôt part en relecture humaine, jamais en `failed`, jamais régénéré", async () => {
    for (const etat of [null, "completed", "failed"]) {
      replierMock.mockClear();
      findManyMock.mockResolvedValue([depot()]);
      const { queue, add } = file(etat);
      const r = await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS, 5);
      expect(replierMock).toHaveBeenCalledWith("dep-1", "chaine_relecture_figee");
      expect(add).not.toHaveBeenCalled();
      expect(r.closed).toBe(1);
    }
  });

  it("une erreur sur un dépôt n'arrête pas le balayage", async () => {
    findManyMock.mockResolvedValue([depot()]);
    replierMock.mockRejectedValueOnce(new Error("base"));
    const { queue } = file(null);
    const r = await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS, 5);
    expect(r.skipped).toBe(1);
  });
});
