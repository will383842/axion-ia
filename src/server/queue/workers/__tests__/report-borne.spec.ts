import { beforeEach, describe, expect, it, vi } from "vitest";

const updateMock = vi.hoisted(() => vi.fn().mockResolvedValue({ count: 1 }));
const alerteMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const ficheMock = vi.hoisted(() => vi.fn().mockResolvedValue({ count: 1 }));
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { updateMany: updateMock }, reviewQueue: { updateMany: ficheMock } },
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertReportsMax: alerteMock,
}));
vi.mock("@/server/content-gen/chaine/branchement/execution-io", () => ({
  prochainMatinParis: (_d: Date, etalement: number) => new Date(1_000_000 + etalement * 60_000),
}));

import { DelayedError } from "bullmq";
import { reporterBorne } from "../lib-report-borne";

function faireJob(data: Record<string, unknown>) {
  return {
    data: { contentGenJobId: "j1", ...data },
    token: "tok",
    moveToDelayed: vi.fn().mockResolvedValue(undefined),
    updateData: vi.fn().mockResolvedValue(undefined),
  };
}
const params = {
  contentGenJobId: "j1",
  contentType: "blog_article",
  campaignId: null,
  motif: "plafond_jour",
};

const horsBudget = { ...params, motif: "guide_absent" };

beforeEach(() => vi.clearAllMocks());

describe("reporterBorne (R3 + R6)", () => {
  it("report : job repassé queued, compteur monté dans la charge, réveil étalé, DelayedError", async () => {
    const job = faireJob({});
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    expect(updateMock.mock.calls[0]![0].data).toMatchObject({
      status: "queued",
      completedAt: null,
    });
    expect(job.updateData).toHaveBeenCalledWith({ contentGenJobId: "j1", reportsBudget: 1 });
    expect(job.moveToDelayed).toHaveBeenCalledTimes(1);
    expect(alerteMock).not.toHaveBeenCalled();
  });

  it("un job déjà en file, sans compteur, est accepté (format inchangé)", async () => {
    const job = faireJob({ inputPayload: { slotIndex: 3 } });
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    expect(job.updateData).toHaveBeenCalledWith(expect.objectContaining({ reportsBudget: 1 }));
  });

  it("jamais d'échec définitif pour un plafond : le statut n'est jamais « failed »", async () => {
    const job = faireJob({ reports: 4 });
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    for (const c of updateMock.mock.calls) expect(c[0].data.status).not.toBe("failed");
  });

  it("maximum atteint (motif hors budget) : arrêt (cancelled), alerte, plus de report", async () => {
    const job = faireJob({ reports: 5 });
    const apres = vi.fn().mockResolvedValue(undefined);
    await reporterBorne(job as never, { ...params, motif: "guide_absent", apresArret: apres });
    expect(updateMock.mock.calls[0]![0].data).toMatchObject({ status: "cancelled" });
    expect(updateMock.mock.calls[0]![0].data.errorMessage).toContain("reports_max_atteint");
    expect(alerteMock).toHaveBeenCalledWith("blog_article", null, "guide_absent", 5);
    expect(apres).toHaveBeenCalled();
    expect(job.moveToDelayed).not.toHaveBeenCalled();
  });

  it("arrêt (cancelled) : la fiche `needs_edits` revient à la relecture ; report : fiche intacte", async () => {
    await reporterBorne(faireJob({ reports: 5 }) as never, horsBudget);
    expect(ficheMock).toHaveBeenCalledWith({
      where: { jobId: "j1", status: "needs_edits" },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    ficheMock.mockClear();
    await expect(reporterBorne(faireJob({}) as never, params)).rejects.toBeInstanceOf(DelayedError);
    expect(ficheMock).not.toHaveBeenCalled();
  });

  it("arrêt écrit par personne (count 0) : fiche intacte", async () => {
    updateMock.mockResolvedValueOnce({ count: 0 });
    await reporterBorne(faireJob({ reports: 5 }) as never, horsBudget);
    expect(ficheMock).not.toHaveBeenCalled();
  });

  it("deux jobs différents ne se réveillent pas à la même minute", async () => {
    const reveils = new Set<number>();
    for (let i = 0; i < 20; i++) {
      const job = faireJob({});
      await reporterBorne(job as never, { ...params, contentGenJobId: `job-${i}` }).catch(
        () => undefined,
      );
      reveils.add(job.moveToDelayed.mock.calls[0]![0] as number);
    }
    expect(reveils.size).toBeGreaterThan(5);
  });
});

describe("reporterBorne — budget du jour ou du mois : jamais annulé", () => {
  it.each([5, 6, 30])("reportsBudget à %i : queued + DelayedError, jamais cancelled", async (n) => {
    for (const motif of ["plafond_jour", "plafond_mois"]) {
      updateMock.mockClear();
      const job = faireJob({ reportsBudget: n });
      await expect(reporterBorne(job as never, { ...params, motif })).rejects.toBeInstanceOf(
        DelayedError,
      );
      expect(updateMock.mock.calls[0]![0].data).toMatchObject({
        status: "queued",
        errorMessage: `report_${motif}: ${n + 1}`,
      });
      for (const c of updateMock.mock.calls) expect(c[0].data.status).not.toBe("cancelled");
      expect(job.updateData).toHaveBeenCalledWith(
        expect.objectContaining({ reportsBudget: n + 1 }),
      );
      expect(job.moveToDelayed).toHaveBeenCalledTimes(1);
    }
    expect(ficheMock).not.toHaveBeenCalled();
  });

  it("ancien job `reports: 5` + plafond_jour : reporté, `reports` intact", async () => {
    const job = faireJob({ reports: 5 });
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    expect(job.updateData).toHaveBeenCalledWith({
      contentGenJobId: "j1",
      reports: 5,
      reportsBudget: 1,
    });
  });

  it("compteurs indépendants : guide_absent à 5 s'arrête malgré reportsBudget", async () => {
    const job = faireJob({ reports: 5, reportsBudget: 2 });
    await reporterBorne(job as never, horsBudget);
    expect(updateMock.mock.calls[0]![0].data).toMatchObject({ status: "cancelled" });
    expect(job.moveToDelayed).not.toHaveBeenCalled();
    const neuf = faireJob({ reportsBudget: 30 });
    await expect(reporterBorne(neuf as never, horsBudget)).rejects.toBeInstanceOf(DelayedError);
    expect(neuf.updateData).toHaveBeenCalledWith({
      contentGenJobId: "j1",
      reports: 1,
      reportsBudget: 30,
    });
  });

  it("alerte à chaque multiple de 5 seulement, et le job reste en attente", async () => {
    for (let n = 0; n < 11; n++) {
      await reporterBorne(faireJob({ reportsBudget: n }) as never, params).catch(() => undefined);
    }
    expect(alerteMock.mock.calls).toEqual([
      ["blog_article", null, "plafond_jour", 5, { resteEnAttente: true }],
      ["blog_article", null, "plafond_jour", 10, { resteEnAttente: true }],
    ]);
  });

  it("0 ligne touchée : le job n'est pas déplacé", async () => {
    updateMock.mockResolvedValueOnce({ count: 0 });
    const job = faireJob({});
    await reporterBorne(job as never, params);
    expect(job.moveToDelayed).not.toHaveBeenCalled();
    expect(job.updateData).not.toHaveBeenCalled();
  });
});
