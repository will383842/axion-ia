// @vitest-environment node
/**
 * Annulé puis relancé : l'ancien texte ne se publie pas (fiche remise `pending` AVANT le passage
 * à `queued`), et la régénération de la boucle qualité restée dans la file est retirée, à la
 * relance comme à l'annulation. Données de test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { ordre, ficheUpdateMany, jobUpdate, jobFindUnique } = vi.hoisted(() => {
  const ordre: string[] = [];
  return {
    ordre,
    ficheUpdateMany: vi.fn(async () => {
      ordre.push("fiche");
      return { count: 1 };
    }),
    jobUpdate: vi.fn(async () => {
      ordre.push("job");
      return { count: 1 };
    }),
    jobFindUnique: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { update: jobUpdate, findUnique: jobFindUnique, updateMany: jobUpdate },
    reviewQueue: { updateMany: ficheUpdateMany },
  },
}));

import { requeueContentGenJob, retirerRegenerationQualite } from "../backlog-recovery";

const JOB = {
  id: "job-1",
  contentType: "blog_from_title",
  targetSearchIntent: "informational",
  inputPayload: { title: "Titre" },
  retryCount: 0,
};

function file(entrees: Record<string, { state: string; remove: () => Promise<void> }> = {}) {
  return {
    getJob: vi.fn(async (id: string) => {
      const e = entrees[id];
      return e ? { getState: async () => e.state, remove: e.remove } : null;
    }),
    add: vi.fn().mockResolvedValue({}),
  };
}

beforeEach(() => {
  ordre.length = 0;
  ficheUpdateMany.mockClear();
  jobUpdate.mockClear();
  jobFindUnique.mockReset();
  jobFindUnique.mockResolvedValue({ qualityImprovementAttempts: 2 });
});

describe("relance d'un job annulé", () => {
  it("la fiche approuvée ou promue d'un job annulé sans article repasse `pending`, avant `queued`", async () => {
    expect(await requeueContentGenJob(file() as never, JOB)).toBe(true);
    expect(ficheUpdateMany).toHaveBeenCalledWith({
      where: {
        jobId: "job-1",
        status: { in: ["approved", "promoted_t1"] },
        job: { status: "cancelled", outputBlogPostId: null },
      },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    expect(ordre).toEqual(["fiche", "job"]);
  });

  it("une panne sur la fiche n'empêche pas la relance", async () => {
    ficheUpdateMany.mockRejectedValueOnce(new Error("base"));
    expect(await requeueContentGenJob(file() as never, JOB)).toBe(true);
  });

  it("job en vol : la fiche n'est pas touchée", async () => {
    const q = {
      getJob: vi.fn().mockResolvedValue({ getState: async () => "active" }),
      add: vi.fn(),
    };
    expect(await requeueContentGenJob(q as never, JOB)).toBe(false);
    expect(ficheUpdateMany).not.toHaveBeenCalled();
  });

  it("retire la régénération `content-gen-improve-<passes>-<id>` en attente", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const q = file({ "content-gen-improve-2-job-1": { state: "delayed", remove } });
    await requeueContentGenJob(q as never, JOB);
    expect(q.getJob).toHaveBeenCalledWith("content-gen-improve-2-job-1");
    expect(remove).toHaveBeenCalledOnce();
  });
});

describe("retirerRegenerationQualite", () => {
  it("n'enlève pas une entrée active", async () => {
    const remove = vi.fn();
    await retirerRegenerationQualite(
      file({ "content-gen-improve-2-job-1": { state: "active", remove } }) as never,
      "job-1",
    );
    expect(remove).not.toHaveBeenCalled();
  });

  it("entrée absente, job absent ou file en panne : ne lève jamais", async () => {
    await expect(retirerRegenerationQualite(file() as never, "job-1")).resolves.toBeUndefined();
    jobFindUnique.mockResolvedValue(null);
    await expect(retirerRegenerationQualite(file() as never, "job-1")).resolves.toBeUndefined();
    jobFindUnique.mockResolvedValue({ qualityImprovementAttempts: 1 });
    const cassee = { getJob: vi.fn().mockRejectedValue(new Error("redis")) };
    await expect(retirerRegenerationQualite(cassee as never, "job-1")).resolves.toBeUndefined();
  });

  it("retire aussi une entrée `waiting` (annulation depuis la console)", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    await retirerRegenerationQualite(
      file({ "content-gen-improve-2-job-1": { state: "waiting", remove } }) as never,
      "job-1",
    );
    expect(remove).toHaveBeenCalledOnce();
  });
});
