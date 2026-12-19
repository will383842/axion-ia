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

beforeEach(() => vi.clearAllMocks());

describe("reporterBorne (R3 + R6)", () => {
  it("report : job repassé queued, compteur monté dans la charge, réveil étalé, DelayedError", async () => {
    const job = faireJob({});
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    expect(updateMock.mock.calls[0]![0].data).toMatchObject({
      status: "queued",
      completedAt: null,
    });
    expect(job.updateData).toHaveBeenCalledWith({ contentGenJobId: "j1", reports: 1 });
    expect(job.moveToDelayed).toHaveBeenCalledTimes(1);
    expect(alerteMock).not.toHaveBeenCalled();
  });

  it("un job déjà en file, sans compteur, est accepté (format inchangé)", async () => {
    const job = faireJob({ inputPayload: { slotIndex: 3 } });
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    expect(job.updateData).toHaveBeenCalledWith(expect.objectContaining({ reports: 1 }));
  });

  it("jamais d'échec définitif pour un plafond : le statut n'est jamais « failed »", async () => {
    const job = faireJob({ reports: 4 });
    await expect(reporterBorne(job as never, params)).rejects.toBeInstanceOf(DelayedError);
    for (const c of updateMock.mock.calls) expect(c[0].data.status).not.toBe("failed");
  });

  it("maximum atteint : arrêt (cancelled), alerte, plus de report", async () => {
    const job = faireJob({ reports: 5 });
    const apres = vi.fn().mockResolvedValue(undefined);
    await reporterBorne(job as never, { ...params, apresArret: apres });
    expect(updateMock.mock.calls[0]![0].data).toMatchObject({ status: "cancelled" });
    expect(updateMock.mock.calls[0]![0].data.errorMessage).toContain("reports_max_atteint");
    expect(alerteMock).toHaveBeenCalledWith("blog_article", null, "plafond_jour", 5);
    expect(apres).toHaveBeenCalled();
    expect(job.moveToDelayed).not.toHaveBeenCalled();
  });

  it("arrêt (cancelled) : la fiche `needs_edits` revient à la relecture ; report : fiche intacte", async () => {
    await reporterBorne(faireJob({ reports: 5 }) as never, params);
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
    await reporterBorne(faireJob({ reports: 5 }) as never, params);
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
