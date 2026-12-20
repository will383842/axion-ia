// @vitest-environment node
/**
 * Annulé puis relancé : l'ancien texte ne se publie pas (fiche remise `pending` AVANT le passage
 * à `queued`), et la régénération de la boucle qualité restée dans la file est retirée, à la
 * relance comme à l'annulation. Données de test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { ordre, appliquees, ficheUpdateMany, jobUpdate, jobFindUnique } = vi.hoisted(() => {
  const ordre: string[] = [];
  // Écritures « validées » : une transaction qui lève les retire (annulation simulée).
  const appliquees: string[] = [];
  return {
    ordre,
    appliquees,
    ficheUpdateMany: vi.fn(async () => {
      ordre.push("fiche");
      appliquees.push("fiche");
      return { count: 1 };
    }),
    jobUpdate: vi.fn(async () => {
      ordre.push("job");
      appliquees.push("job");
      return { count: 1 };
    }),
    jobFindUnique: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    contentGenJob: { update: jobUpdate, findUnique: jobFindUnique, updateMany: jobUpdate },
    reviewQueue: { updateMany: ficheUpdateMany },
  };
  prisma["$transaction"] = async (fn: (tx: unknown) => unknown) => {
    const avant = appliquees.length;
    try {
      return await fn(prisma);
    } catch (e) {
      appliquees.length = avant; // annulation : rien de ce qui précède n'est gardé
      throw e;
    }
  };
  return { prisma };
});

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
  appliquees.length = 0;
  ficheUpdateMany.mockClear();
  jobUpdate.mockClear();
  jobFindUnique.mockReset();
  jobFindUnique.mockResolvedValue({ qualityImprovementAttempts: 2 });
});

describe("relance d'un job annulé", () => {
  it("job annulé (statut fourni) : la fiche approuvée, promue ou refusée sans article repasse `pending`, avant `queued`", async () => {
    expect(await requeueContentGenJob(file() as never, { ...JOB, status: "cancelled" })).toBe(true);
    expect(ficheUpdateMany).toHaveBeenCalledWith({
      where: {
        jobId: "job-1",
        status: { in: ["approved", "promoted_t1", "rejected"] },
        job: { status: "cancelled", outputBlogPostId: null },
      },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    expect(ordre).toEqual(["fiche", "job"]);
  });

  it("job échoué : seule la fiche DÉCIDÉE PAR UN HUMAIN (reviewedBy non nul) repasse `pending`", async () => {
    expect(await requeueContentGenJob(file() as never, { ...JOB, status: "failed" })).toBe(true);
    expect(ficheUpdateMany).toHaveBeenCalledWith({
      where: {
        jobId: "job-1",
        status: { in: ["approved", "promoted_t1"] },
        reviewedBy: { not: null },
        job: { status: "failed", outputBlogPostId: null },
      },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    expect(ordre).toEqual(["fiche", "job"]);
  });

  it("statut non fourni : la condition de la fiche suit le statut réel du job (annulé OU échoué)", async () => {
    expect(await requeueContentGenJob(file() as never, JOB)).toBe(true);
    const where = (ficheUpdateMany.mock.calls[0] as unknown[])[0] as { where: { OR: unknown[] } };
    expect(where.where.OR).toHaveLength(2);
  });

  it("relance refusée (job plus à l'état lu, count 0) : fiche inchangée (transaction annulée), rien d'enfilé", async () => {
    jobUpdate.mockImplementationOnce(async () => {
      ordre.push("job");
      return { count: 0 };
    });
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "failed" })).toBe(false);
    expect(q.add).not.toHaveBeenCalled();
    // La fiche a bien été écrite dans la transaction, puis annulée avec elle.
    expect(ordre).toEqual(["fiche", "job"]);
    expect(appliquees).toEqual([]);
  });

  it("une panne sur la fiche abandonne la relance (côté sûr) : rien n'est enfilé", async () => {
    ficheUpdateMany.mockRejectedValueOnce(new Error("base"));
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "failed" })).toBe(false);
    expect(q.add).not.toHaveBeenCalled();
    expect(jobUpdate).not.toHaveBeenCalled();
  });

  describe("effet sur une fiche réelle (la condition écrite est rejouée sur des données)", () => {
    type Fiche = { status: string; reviewedBy: string | null; jobStatus: string };
    // Évalue la condition de la fiche telle que la relance l'écrit (statut, relecteur, statut du job).
    const touchee = (where: Record<string, unknown>, f: Fiche): boolean => {
      const ou = where["OR"] as Array<Record<string, unknown>> | undefined;
      if (ou) return ou.some((w) => touchee(w, f));
      const st = (where["status"] as { in: string[] }).in;
      const rel = where["reviewedBy"] as { not: null } | undefined;
      const j = where["job"] as { status: string };
      return st.includes(f.status) && (!rel || f.reviewedBy !== null) && j.status === f.jobStatus;
    };
    const ou = async (f: Fiche) => {
      ficheUpdateMany.mockClear();
      await requeueContentGenJob(file() as never, { ...JOB, status: f.jobStatus });
      const w = (ficheUpdateMany.mock.calls[0] as unknown[])[0] as {
        where: Record<string, unknown>;
      };
      return touchee(w.where, f);
    };

    it("approuvé par un humain, publication échouée, relancé : fiche remise en relecture", async () => {
      expect(await ou({ status: "approved", reviewedBy: "u1", jobStatus: "failed" })).toBe(true);
      expect(await ou({ status: "promoted_t1", reviewedBy: "u1", jobStatus: "failed" })).toBe(true);
    });

    it("auto-approuvé (reviewedBy nul), publication échouée, relancé : fiche intacte, l'article partira", async () => {
      expect(await ou({ status: "approved", reviewedBy: null, jobStatus: "failed" })).toBe(false);
    });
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

describe("annulé par un humain puis relancé : la marque de relecture", () => {
  const ligne = (errorMessage: string | null, inputPayload: unknown = { title: "Titre" }) =>
    jobFindUnique.mockResolvedValue({ status: "cancelled", errorMessage, inputPayload });
  type Ecriture = { data?: { status?: string; inputPayload?: unknown } };
  const ecritures = () => jobUpdate.mock.calls.map((c) => (c as unknown[])[0] as Ecriture);

  it.each([
    "Annulé manuellement par admin",
    "Campagne camp-1 annulée (mode=stop)",
    "review_rejected",
  ])("motif humain « %s » : marque écrite en base ET passée à la file", async (motif) => {
    ligne(motif);
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "cancelled" })).toBe(true);
    const maj = ecritures().find((e) => e.data?.status === "queued")!;
    expect(maj.data?.inputPayload).toEqual({ title: "Titre", relectureHumaineExigee: true });
    expect(q.add.mock.calls[0]![1].inputPayload).toEqual({
      title: "Titre",
      relectureHumaineExigee: true,
    });
  });

  it("motif automatique (doublon) : aucune marque", async () => {
    ligne("Doublon de sujet : annulé");
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "cancelled" })).toBe(true);
    const maj = ecritures().find((e) => e.data?.status === "queued")!;
    expect(maj.data).not.toHaveProperty("inputPayload");
    expect(q.add.mock.calls[0]![1].inputPayload).toEqual({ title: "Titre" });
  });

  it("payload illisible : rien n'est écrasé, la relance est abandonnée", async () => {
    ligne("Annulé manuellement par admin", null);
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "cancelled" })).toBe(false);
    expect(q.add).not.toHaveBeenCalled();
    expect(ecritures().find((e) => e.data?.status === "queued")).toBeUndefined();
  });

  it("lecture en échec : relance abandonnée (traitée comme une annulation humaine)", async () => {
    jobFindUnique.mockRejectedValue(new Error("base"));
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "cancelled" })).toBe(false);
    expect(q.add).not.toHaveBeenCalled();
  });

  it("statut fourni autre que cancelled : aucune relecture, aucune marque", async () => {
    jobFindUnique.mockClear();
    const q = file();
    expect(await requeueContentGenJob(q as never, { ...JOB, status: "failed" })).toBe(true);
    expect(jobFindUnique).not.toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.objectContaining({ errorMessage: true }) }),
    );
    expect(q.add.mock.calls[0]![1].inputPayload).toEqual({ title: "Titre" });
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
