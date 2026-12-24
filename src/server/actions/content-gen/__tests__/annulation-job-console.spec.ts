// @vitest-environment node
/** Annulation depuis la console : retire aussi la régénération de la boucle qualité en file. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { removeGen, removeImprove, getJob, jobUpdateMany, jobFindUnique, fiche, ficheUpdateMany } =
  vi.hoisted(() => {
    const fiche = { status: "needs_edits", reviewNotes: "Ajoutez un exemple." } as Record<
      string,
      unknown
    >;
    const ficheUpdateMany = vi.fn(
      async (a: { where: { status: string }; data: Record<string, unknown> }) => {
        if (fiche["status"] !== a.where.status) return { count: 0 };
        Object.assign(fiche, a.data);
        return { count: 1 };
      },
    );
    const removeGen = vi.fn().mockResolvedValue(undefined);
    const removeImprove = vi.fn().mockResolvedValue(undefined);
    return {
      fiche,
      ficheUpdateMany,
      removeGen,
      removeImprove,
      getJob: vi.fn(async (id: string) =>
        id === "gen-job-1"
          ? { remove: removeGen }
          : id === "content-gen-improve-1-job-1"
            ? { getState: async () => "delayed", remove: removeImprove }
            : null,
      ),
      jobUpdateMany: vi.fn().mockResolvedValue({ count: 1 }),
      jobFindUnique: vi.fn().mockResolvedValue({ qualityImprovementAttempts: 1 }),
    };
  });

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  Queue: vi.fn(() => ({ getJob })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { updateMany: jobUpdateMany, findUnique: jobFindUnique },
    reviewQueue: { updateMany: ficheUpdateMany },
  },
}));
const { libererSujets } = vi.hoisted(() => ({ libererSujets: vi.fn() }));
vi.mock("@/server/content-gen/porte-qualite-contexte-reel-io", () => ({
  libererIntentionsDeJobsEcartes: libererSujets,
}));
vi.mock("../_auth", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ user: { id: "u" } }),
  requireSuperAdmin: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

import { cancelJob } from "../jobs";

describe("cancelJob", () => {
  beforeEach(() => {
    process.env.REDIS_URL = "redis://test:6379";
    removeGen.mockClear();
    removeImprove.mockClear();
    libererSujets.mockClear();
    jobUpdateMany.mockResolvedValue({ count: 1 });
    Object.assign(fiche, { status: "needs_edits", reviewNotes: "Ajoutez un exemple." });
  });

  it("retire l'entrée de génération ET la régénération de la boucle qualité", async () => {
    await cancelJob("job-1");
    expect(removeGen).toHaveBeenCalledOnce();
    expect(removeImprove).toHaveBeenCalledOnce();
  });

  it("le sujet réservé par le job annulé est rendu ; rien d'annulé : rien rendu", async () => {
    await cancelJob("job-1");
    expect(libererSujets).toHaveBeenCalledWith(["job-1"]);
    libererSujets.mockClear();
    jobUpdateMany.mockResolvedValue({ count: 0 });
    await cancelJob("job-1");
    expect(libererSujets).not.toHaveBeenCalled();
  });

  it("fiche `needs_edits` rendue à la relecture, consigne conservée", async () => {
    await cancelJob("job-1");
    expect(fiche["status"]).toBe("pending");
    expect(fiche["reviewNotes"]).toBe("Ajoutez un exemple.");
  });

  it.each(["approved", "rejected"])("fiche %s : inchangée", async (statut) => {
    fiche["status"] = statut;
    await cancelJob("job-1");
    expect(fiche["status"]).toBe(statut);
  });

  it("rien n'a été annulé (count 0) : la fiche n'est pas touchée", async () => {
    jobUpdateMany.mockResolvedValue({ count: 0 });
    await cancelJob("job-1");
    expect(fiche["status"]).toBe("needs_edits");
  });

  describe("annulation selon le statut (condition `notIn` évaluée comme la vraie base)", () => {
    function base(statut: string) {
      const ecrit: Array<{ status: string; errorMessage: string; completedAt: Date }> = [];
      jobUpdateMany.mockImplementation(
        async (a: {
          where: { status: { notIn: string[] } };
          data: { status: string; errorMessage: string; completedAt: Date };
        }) => {
          if (a.where.status.notIn.includes(statut)) return { count: 0 };
          ecrit.push(a.data);
          return { count: 1 };
        },
      );
      return ecrit;
    }

    it("job en échec : annulé, motif d'annulation posé, date de fin posée", async () => {
      const ecrit = base("failed");
      expect(await cancelJob("job-1")).toEqual({ ok: true });
      expect(ecrit).toHaveLength(1);
      expect(ecrit[0]).toMatchObject({
        status: "cancelled",
        errorMessage: "Annulé manuellement par admin",
      });
      expect(ecrit[0]!.completedAt).toBeInstanceOf(Date);
    });

    it.each(["published", "cancelled"])("job %s : refusé, rien écrit", async (statut) => {
      const ecrit = base(statut);
      expect(await cancelJob("job-1")).toMatchObject({ ok: false });
      expect(ecrit).toHaveLength(0);
    });
  });
});
