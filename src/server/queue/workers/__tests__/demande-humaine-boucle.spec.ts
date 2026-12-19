/**
 * Lot F2 — la demande de modifications d'un relecteur est consommée par la boucle qualité :
 * consigne dans `judgeIssues`, juge non appelé, UN essai compté, même clé au rejeu, repli propre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { marqueurDemande, texteDemande } from "@/server/content-gen/quality/demande-humaine";

const h = vi.hoisted(() => ({
  processor: null as null | ((job: unknown) => Promise<unknown>),
  add: vi.fn(),
  reviewArticle: vi.fn(),
  reviewFindUnique: vi.fn(),
  reviewUpdateMany: vi.fn(),
  reviewUpsert: vi.fn(),
  jobFindUnique: vi.fn(),
  jobUpdate: vi.fn(),
  jobUpdateMany: vi.fn(),
  log: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Worker: vi.fn().mockImplementation((_q: string, p: (job: unknown) => Promise<unknown>) => {
    h.processor = p;
    return { on: vi.fn(), close: vi.fn() };
  }),
  Queue: vi.fn().mockImplementation(() => ({ add: h.add })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewQueue: {
      findUnique: h.reviewFindUnique,
      updateMany: h.reviewUpdateMany,
      upsert: h.reviewUpsert,
    },
    contentGenJob: {
      findUnique: h.jobFindUnique,
      update: h.jobUpdate,
      updateMany: h.jobUpdateMany,
    },
    costLedger: { aggregate: vi.fn().mockResolvedValue({ _sum: { costUsd: 0 } }) },
  },
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: vi.fn(async (_k: string, d: unknown) => d),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  persistContentGenConfig: vi.fn(),
  readKillSwitchFailSafe: vi.fn().mockResolvedValue({ active: false }),
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logGeneration: h.log,
  logStep: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/content-gen/reviewer/llm-judge", () => ({
  reviewArticle: h.reviewArticle,
  JUDGE_THRESHOLDS: { PUBLISH_MIN: 8.5, IMPROVE_MIN: 6 },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/server/content-gen/publication/enfiler-publication", () => ({
  enqueuePublish: vi.fn(),
}));

process.env["REDIS_URL"] = "redis://test.invalid:6379";

const DEMANDE_LE = new Date("2026-12-18T10:00:00.000Z");
const DEBUT_JOB = new Date("2026-12-18T09:00:00.000Z");
const CONSIGNE = "Ajoutez trois exemples chiffrés dans la deuxième partie.";

function jobEnBase(over: Record<string, unknown> = {}) {
  return {
    id: "job-1",
    status: "quality_improving",
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: { primaryKeyword: "ia" },
    outputJsonRaw: { title: "T", bodyHtml: "<p>x</p>" },
    qualityImprovementAttempts: 0,
    startedAt: DEBUT_JOB,
    qualityScore: 80,
    doctrineCheckPassed: true,
    campaignId: null,
    ...over,
  };
}

async function passer() {
  const mod = await import("../content-quality-improver-worker");
  mod.startQualityImproverWorker();
  await h.processor!({ id: "bull-1", data: { contentGenJobId: "job-1", previousScore: 80 } });
}

beforeEach(() => {
  vi.clearAllMocks();
  h.reviewFindUnique.mockResolvedValue({
    status: "needs_edits",
    reviewNotes: CONSIGNE,
    reviewedAt: DEMANDE_LE,
  });
  h.jobFindUnique.mockResolvedValue(jobEnBase());
  h.jobUpdateMany.mockResolvedValue({ count: 1 });
  h.reviewUpdateMany.mockResolvedValue({ count: 1 });
  h.add.mockResolvedValue({});
  h.reviewArticle.mockResolvedValue(null);
});

// Le premier import à froid du worker dépasse 5 s sur une machine CI chargée avec couverture.
describe("boucle qualité : demande humaine", { timeout: 30_000 }, () => {
  it("la consigne se retrouve dans judgeIssues, le juge n'est PAS appelé, UNE régénération part", async () => {
    await passer();
    expect(h.reviewArticle).not.toHaveBeenCalled();
    const ecriture = h.jobUpdateMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
      data: { qualityImprovementAttempts: unknown; outputJsonRaw: Record<string, unknown> };
    };
    const issues = ecriture.data.outputJsonRaw["judgeIssues"] as string;
    expect(issues.startsWith(marqueurDemande(DEMANDE_LE))).toBe(true);
    expect(issues).toContain(CONSIGNE);
    expect(issues).toContain("ne lève aucune règle ni aucune garde");
    expect(ecriture.data.qualityImprovementAttempts).toEqual({ increment: 1 });
    expect(ecriture.data.outputJsonRaw["title"]).toBe("T"); // le reste de la sortie est conservé
    expect(h.add).toHaveBeenCalledTimes(1);
    expect(h.add.mock.calls[0]![2]).toEqual({ jobId: "content-gen-improve-1-job-1" });
  });

  it("rejeu (marqueur déjà posé) : aucun essai recompté, même clé renvoyée", async () => {
    h.jobFindUnique.mockResolvedValue(
      jobEnBase({
        qualityImprovementAttempts: 1,
        outputJsonRaw: { title: "T", judgeIssues: texteDemande(DEMANDE_LE, CONSIGNE) },
      }),
    );
    await passer();
    expect(h.jobUpdateMany).not.toHaveBeenCalled();
    expect(h.reviewArticle).not.toHaveBeenCalled();
    expect(h.add.mock.calls[0]![2]).toEqual({ jobId: "content-gen-improve-1-job-1" });
  });

  it("deux passages du même job : un seul essai compté, même clé", async () => {
    await passer(); // 1er passage : compte l'essai 1
    const cle1 = (h.add.mock.calls[0]![2] as { jobId: string }).jobId;
    const ecrit = (h.jobUpdateMany.mock.calls[0]![0] as { data: { outputJsonRaw: unknown } }).data
      .outputJsonRaw;
    h.jobFindUnique.mockResolvedValue(
      jobEnBase({ qualityImprovementAttempts: 1, outputJsonRaw: ecrit }),
    );
    await passer(); // 2e passage : même demande
    expect(h.jobUpdateMany).toHaveBeenCalledTimes(1);
    expect((h.add.mock.calls[1]![2] as { jobId: string }).jobId).toBe(cle1);
  });

  it("échec d'envoi : job en needs_review, fiche en pending, journal explicite", async () => {
    h.add.mockRejectedValue(new Error("redis coupé"));
    await passer();
    expect(h.jobUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "job-1", status: "quality_improving", startedAt: DEBUT_JOB },
      data: { status: "needs_review" },
    });
    expect(h.reviewUpdateMany).toHaveBeenCalledWith({
      where: { jobId: "job-1", status: "needs_edits" },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    expect(h.log.mock.calls[0]![0]).toMatchObject({ level: "error", jobId: "job-1" });
  });

  it("essais au plafond (max = 2) : une demande humaine neuve part (max + 1), l'essai est compté", async () => {
    h.jobFindUnique.mockResolvedValue(jobEnBase({ qualityImprovementAttempts: 2 }));
    await passer();
    expect(h.add).toHaveBeenCalledTimes(1);
    expect(h.add.mock.calls[0]![2]).toEqual({ jobId: "content-gen-improve-3-job-1" });
    expect(h.reviewArticle).not.toHaveBeenCalled();
  });

  it("à max + 1 essais faits : demande humaine refusée, needs_review, rien n'est envoyé", async () => {
    h.jobFindUnique.mockResolvedValue(jobEnBase({ qualityImprovementAttempts: 3 }));
    await passer();
    expect(h.add).not.toHaveBeenCalled();
    expect(h.jobUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "job-1",
        status: "quality_improving",
        startedAt: DEBUT_JOB,
        qualityImprovementAttempts: 3,
      },
      data: { status: "needs_review" },
    });
  });

  it("boucle automatique (fiche pending) : toujours arrêtée à max, pas de max + 1", async () => {
    h.reviewFindUnique.mockResolvedValue({
      status: "pending",
      reviewNotes: null,
      reviewedAt: null,
    });
    h.jobFindUnique.mockResolvedValue(jobEnBase({ qualityImprovementAttempts: 2 }));
    await passer();
    expect(h.reviewArticle).not.toHaveBeenCalled();
    expect(h.add).not.toHaveBeenCalled();
    expect(h.jobUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "job-1",
        status: "quality_improving",
        startedAt: DEBUT_JOB,
        qualityImprovementAttempts: 2,
      },
      data: { status: "needs_review" },
    });
  });

  it("rejeu, essais au plafond et marqueur présent : rien recompté, même clé, pas de needs_review", async () => {
    h.jobFindUnique.mockResolvedValue(
      jobEnBase({
        qualityImprovementAttempts: 3, // max + 1 : l'essai de la demande est déjà compté
        outputJsonRaw: { title: "T", judgeIssues: texteDemande(DEMANDE_LE, CONSIGNE) },
      }),
    );
    await passer();
    expect(h.jobUpdateMany).not.toHaveBeenCalled();
    expect(h.jobUpdate).not.toHaveBeenCalled();
    expect(h.add.mock.calls[0]![2]).toEqual({ jobId: "content-gen-improve-3-job-1" });
  });

  it("échec d'envoi et job annulé entre-temps (0 ligne) : la fiche n'est pas remise en pending", async () => {
    h.add.mockRejectedValue(new Error("redis coupé"));
    h.jobUpdateMany
      .mockResolvedValueOnce({ count: 1 }) // essai compté
      .mockResolvedValueOnce({ count: 0 }); // retrait du job : annulé entre-temps
    await passer();
    expect(h.reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("demande humaine et job annulé avant la lecture : rien n'est réécrit ni remis en file", async () => {
    h.jobFindUnique.mockResolvedValue(jobEnBase({ status: "cancelled" }));
    await passer();
    expect(h.jobUpdateMany).not.toHaveBeenCalled();
    expect(h.jobUpdate).not.toHaveBeenCalled();
    expect(h.add).not.toHaveBeenCalled();
    expect(h.reviewUpdateMany).not.toHaveBeenCalled();
    expect(h.reviewArticle).not.toHaveBeenCalled();
  });

  it("demande humaine et annulation PENDANT la prise en charge (0 ligne) : rien n'est remis en file", async () => {
    h.jobUpdateMany.mockResolvedValue({ count: 0 });
    await passer();
    const ecriture = h.jobUpdateMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    // La prise est gardée par le statut ET le jeton lus : un job relancé n'est pas le nôtre.
    expect(ecriture.where).toMatchObject({ status: "quality_improving", startedAt: DEBUT_JOB });
    expect(h.add).not.toHaveBeenCalled();
    expect(h.reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("sans demande humaine (fiche pending) : comportement inchangé, le juge est appelé", async () => {
    h.reviewFindUnique.mockResolvedValue({
      status: "pending",
      reviewNotes: null,
      reviewedAt: null,
    });
    await passer();
    expect(h.reviewArticle).toHaveBeenCalledTimes(1);
  });

  it("sans fiche du tout : comportement inchangé", async () => {
    h.reviewFindUnique.mockResolvedValue(null);
    await passer();
    expect(h.reviewArticle).toHaveBeenCalledTimes(1);
  });
});

describe("worker de génération : fiche needs_edits", () => {
  it("l'approbation automatique et la boucle sont coupées, la fiche illisible aussi", async () => {
    const { statutSortieSelonFiche } =
      await import("@/server/content-gen/quality/demande-humaine-io");
    h.reviewFindUnique.mockResolvedValue({ status: "needs_edits" });
    expect(await statutSortieSelonFiche("approved", "job-1")).toBe("needs_review");
    expect(await statutSortieSelonFiche("quality_improving", "job-1")).toBe("needs_review");
    h.reviewFindUnique.mockRejectedValue(new Error("base coupée"));
    expect(await statutSortieSelonFiche("approved", "job-1")).toBe("needs_review");
    h.reviewFindUnique.mockResolvedValue(null);
    expect(await statutSortieSelonFiche("approved", "job-1")).toBe("approved");
  });

  it("le worker de génération applique ce contrôle APRÈS le choix de nextStatus et AVANT l'écriture", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/content-gen-worker.ts"),
      "utf-8",
    );
    const choix = src.indexOf(
      'else if (fullAutoPublishRequested || plan365AutoRequested) nextStatus = "approved";',
    );
    const controle = src.indexOf(
      "nextStatus = await statutSortieSelonFiche(nextStatus, contentGenJobId);",
    );
    const ecriture = src.indexOf("status: nextStatus,\n", controle);
    expect(choix).toBeGreaterThan(0);
    expect(controle).toBeGreaterThan(choix);
    expect(ecriture).toBeGreaterThan(controle);
  });
});

describe("worker de publication : coupe-circuit illisible", () => {
  it("le coupe-circuit est lu en fail-safe (base illisible = actif), plus par la lecture permissive", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/content-publish-worker.ts"),
      "utf-8",
    );
    expect(src).toContain("const killSwitch = await readKillSwitchFailSafe();");
    expect(src).not.toMatch(/readContentGenConfig<\{ active: boolean \}>\(\s*"kill_switch"/);
  });
});
