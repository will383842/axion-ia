import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewFindUnique = vi.fn();
const reviewUpdateMany = vi.fn();
const jobFindUnique = vi.fn();
const jobUpdateMany = vi.fn();
const activityLog = vi.fn();
const queueAdd = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    reviewQueue: { updateMany: (a: unknown) => reviewUpdateMany(a) },
    contentGenJob: { updateMany: (a: unknown) => jobUpdateMany(a) },
  };
  return {
    prisma: {
      reviewQueue: { findUnique: (a: unknown) => reviewFindUnique(a) },
      contentGenJob: { findUnique: (a: unknown) => jobFindUnique(a) },
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({ add: (...a: unknown[]) => queueAdd(...a) })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => activityLog(a),
}));

import { restaurerVersionPrecedente } from "../review";

const session = (role: string) => ({ user: { id: "u-1", email: "admin@example.test", role } });
const colonnes = {
  qualityScore: 80,
  seoScore: 70,
  readabilityScore: 60,
  plagiarismScore: 1,
  doctrineCheckPassed: true,
  factCheckScore: 90,
  editorialScore: 85,
};
const ANCIENNE = {
  title: "Ancien",
  bodyHtml: "<p>Ancien texte.</p>",
  factCheckClaudePasse: { le: "x" },
  derogationReserves: { par: "z" },
  judgeIssues: ["a"],
};
const ACTUELLE = {
  title: "Actuel",
  bodyHtml: "<p>Texte actuel.</p>",
  judgeIssues: ["b"],
  forcageSousSeuil: { par: "y" },
  versionsPrecedentes: [
    {
      enregistreeLe: "2026-12-18T10:00:00.000Z",
      motif: "demande_modifications",
      sortie: ANCIENNE,
      ...colonnes,
      qualityScore: 82,
    },
  ],
};
const dateMaj = new Date("2026-12-19T10:00:00Z");
const job = (over: Record<string, unknown> = {}) => ({
  status: "needs_review",
  startedAt: new Date("2026-12-19T09:00:00Z"),
  updatedAt: dateMaj,
  qualityImprovementAttempts: 1,
  outputJsonRaw: ACTUELLE,
  ...colonnes,
  qualityScore: 55,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue(session("admin"));
  reviewFindUnique.mockResolvedValue({ status: "pending", jobId: "job-1" });
  jobFindUnique.mockResolvedValue(job());
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  jobUpdateMany.mockResolvedValue({ count: 1 });
});

describe("restaurerVersionPrecedente", () => {
  it("refuse sans accès administrateur", async () => {
    authMock.mockResolvedValue(null);
    await expect(
      restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z"),
    ).rejects.toThrow();
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });

  it.each([-1, 1, 7, 1.5])("index invalide %s : refus lisible, rien d'écrit", async (i) => {
    let r;
    try {
      r = await restaurerVersionPrecedente("rev-1", i, "2026-12-18T10:00:00.000Z");
    } catch {
      r = { ok: false } as const; // refusé par la validation Zod
    }
    expect(r.ok).toBe(false);
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });

  it("échange : l'ancienne revient avec ses notes et preuves, sans dérogation ni retour du juge", async () => {
    const r = await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
    expect(r).toEqual({ ok: true });
    const arg = jobUpdateMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(arg.where).toMatchObject({
      id: "job-1",
      startedAt: new Date("2026-12-19T09:00:00Z"),
      qualityImprovementAttempts: 1,
      updatedAt: dateMaj,
    });
    const sortie = arg.data.outputJsonRaw as Record<string, unknown>;
    expect(sortie.title).toBe("Ancien");
    expect(sortie.factCheckClaudePasse).toEqual({ le: "x" });
    expect(sortie.derogationReserves).toBeUndefined();
    expect(sortie.judgeIssues).toBeUndefined();
    expect(arg.data.qualityScore).toBe(82);
    const versions = sortie.versionsPrecedentes as Array<{
      motif: string;
      qualityScore: number;
      sortie: Record<string, unknown>;
    }>;
    expect(versions).toHaveLength(1);
    expect(versions[0]).toMatchObject({ motif: "restauration", qualityScore: 55 });
    expect(versions[0]!.sortie.title).toBe("Actuel");
    expect(versions[0]!.sortie.forcageSousSeuil).toBeUndefined();
    expect(versions[0]!.sortie.versionsPrecedentes).toBeUndefined();
    expect(activityLog).toHaveBeenCalledTimes(1);
  });

  it("ne passe jamais la fiche en approuvé et n'enfile rien ; le job revient « à relire » (item 1)", async () => {
    await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
    expect(JSON.stringify(reviewUpdateMany.mock.calls)).not.toContain("approved");
    const data = (jobUpdateMany.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
    expect(data.status).toBe("needs_review");
    expect(data.errorMessage).toBeNull();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("job `failed` restauré : statut needs_review et message d'erreur effacés (item 1)", async () => {
    jobFindUnique.mockResolvedValue(job({ status: "failed" }));
    expect(await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z")).toEqual({
      ok: true,
    });
    const arg = jobUpdateMany.mock.calls[0]![0] as {
      where: { status: unknown };
      data: Record<string, unknown>;
    };
    expect(arg.where.status).toEqual({ in: ["needs_review", "failed"] });
    expect(arg.data).toMatchObject({ status: "needs_review", errorMessage: null });
  });

  it.each([
    ["sans title", { bodyHtml: "<p>Corps.</p>" }],
    ["title vide", { title: "  ", bodyHtml: "<p>Corps.</p>" }],
    ["sans bodyHtml", { title: "Titre" }],
    ["bodyHtml vide", { title: "Titre", bodyHtml: "" }],
  ])("version %s : restauration refusée, rien d'écrit (item 8)", async (_n, sortie) => {
    jobFindUnique.mockResolvedValue(
      job({
        outputJsonRaw: {
          ...ACTUELLE,
          versionsPrecedentes: [
            {
              enregistreeLe: "2026-12-18T10:00:00.000Z",
              motif: "demande_modifications",
              sortie,
              ...colonnes,
            },
          ],
        },
      }),
    );
    const r = await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
    expect(r).toMatchObject({ ok: false });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });

  it("aller-retour : restaurer la version créée remet le texte actuel", async () => {
    await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
    const ecrit = (jobUpdateMany.mock.calls[0]![0] as { data: { outputJsonRaw: unknown } }).data
      .outputJsonRaw;
    jobFindUnique.mockResolvedValue(job({ outputJsonRaw: ecrit, qualityScore: 82 }));
    const dateVersion = (ecrit as { versionsPrecedentes: Array<{ enregistreeLe: string }> })
      .versionsPrecedentes[0]!.enregistreeLe;
    await restaurerVersionPrecedente("rev-1", 0, dateVersion);
    const retour = (jobUpdateMany.mock.calls[1]![0] as { data: Record<string, unknown> }).data;
    expect((retour.outputJsonRaw as Record<string, unknown>).title).toBe("Actuel");
    expect(retour.qualityScore).toBe(55);
  });

  it("concurrence : 0 ligne écrite = refus lisible", async () => {
    jobUpdateMany.mockResolvedValue({ count: 0 });
    const r = await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
    expect(r).toMatchObject({ ok: false });
    expect(activityLog).not.toHaveBeenCalled();
  });

  it("refuse si la fiche n'est plus en attente, ou si le job réécrit son texte", async () => {
    reviewFindUnique.mockResolvedValue({ status: "approved", jobId: "job-1" });
    expect(await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z")).toMatchObject({
      ok: false,
    });
    reviewFindUnique.mockResolvedValue({ status: "pending", jobId: "job-1" });
    jobFindUnique.mockResolvedValue(job({ status: "quality_improving" }));
    expect(await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z")).toMatchObject({
      ok: false,
    });
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });

  it("fiche : 0 ligne écrite = refus, ni job écrit ni journal ; le filtre porte {id, status:'pending'}", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    const r = await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
    expect(r).toMatchObject({ ok: false });
    expect(reviewUpdateMany).toHaveBeenCalledTimes(1);
    expect((reviewUpdateMany.mock.calls[0]![0] as { where: unknown }).where).toEqual({
      id: "rev-1",
      status: "pending",
    });
    expect(jobUpdateMany).not.toHaveBeenCalled();
    expect(activityLog).not.toHaveBeenCalled();
  });

  it("correctif 1 : la date vue ne correspond plus à l'index = refus lisible, rien d'écrit", async () => {
    const r = await restaurerVersionPrecedente("rev-1", 0, "2026-12-17T08:00:00.000Z");
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toMatch(/liste des versions a changé/);
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(jobUpdateMany).not.toHaveBeenCalled();
    expect(activityLog).not.toHaveBeenCalled();
  });

  it.each(["", undefined, 42])(
    "correctif 1 : date vue absente ou invalide (%s) = refus",
    async (v) => {
      const r = await restaurerVersionPrecedente("rev-1", 0, v as unknown as string);
      expect(r).toMatchObject({ ok: false });
      expect(jobUpdateMany).not.toHaveBeenCalled();
    },
  );

  it.each([Number.NaN, Infinity, 1.5, -1, 101])(
    "correctif 3 : index %s = refus lisible, jamais d'exception",
    async (i) => {
      const r = await restaurerVersionPrecedente("rev-1", i, "2026-12-18T10:00:00.000Z");
      expect(r).toMatchObject({ ok: false });
      expect(typeof (r as { message: string }).message).toBe("string");
      expect(jobUpdateMany).not.toHaveBeenCalled();
    },
  );

  it.each([null, undefined, "x", NaN])(
    "correctif 4 : version dont la note vaut %s = restauration refusée",
    async (note) => {
      const sortieSansNote = {
        ...ACTUELLE,
        versionsPrecedentes: [
          {
            enregistreeLe: "2026-12-18T10:00:00.000Z",
            motif: "demande_modifications",
            sortie: ANCIENNE,
            ...colonnes,
            qualityScore: note,
          },
        ],
      };
      jobFindUnique.mockResolvedValue(job({ outputJsonRaw: sortieSansNote }));
      const r = await restaurerVersionPrecedente("rev-1", 0, "2026-12-18T10:00:00.000Z");
      expect(r).toMatchObject({ ok: false });
      expect((r as { message: string }).message).toMatch(/note qualité/);
      expect(reviewUpdateMany).not.toHaveBeenCalled();
      expect(jobUpdateMany).not.toHaveBeenCalled();
    },
  );
});
