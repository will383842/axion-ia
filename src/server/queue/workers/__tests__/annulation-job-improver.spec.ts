/**
 * Boucle qualité : un job annulé n'est ni jugé, ni remis en file, ni publié (tests 8 et 9).
 * Fausse base qui applique les conditions de `updateMany` ; identifiants de test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    ligne: null as null | Record<string, unknown>,
    surJuge: (async () => undefined) as () => Promise<void>,
  };
  const correspond = (w: Record<string, unknown>) => {
    const l = etat.ligne!;
    if (w["id"] !== l["id"]) return false;
    if ("status" in w && w["status"] !== l["status"]) return false;
    if ("startedAt" in w && String(w["startedAt"]) !== String(l["startedAt"])) return false;
    if (
      "qualityImprovementAttempts" in w &&
      w["qualityImprovementAttempts"] !== l["qualityImprovementAttempts"]
    )
      return false;
    return true;
  };
  const updateMany = vi.fn(
    async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      if (!correspond(a.where)) return { count: 0 };
      for (const [k, v] of Object.entries(a.data)) {
        if (v && typeof v === "object" && "increment" in (v as object)) {
          etat.ligne![k] = (etat.ligne![k] as number) + 1;
        } else etat.ligne![k] = v;
      }
      return { count: 1 };
    },
  );
  const prisma = {
    contentGenJob: {
      findUnique: vi.fn(async () => ({ ...etat.ligne })),
      updateMany,
    },
    reviewQueue: {
      upsert: vi.fn(async () => ({ id: "rq-1" })),
      findUnique: async () => null,
      updateMany: vi.fn(async () => ({ count: 0 })),
      createMany: vi.fn(async () => ({ count: 1 })),
    },
    $transaction: async (fn: (tx: unknown) => unknown): Promise<unknown> => fn(prisma),
    costLedger: { aggregate: vi.fn(async () => ({ _sum: { costUsd: 0 } })) },
    coverageCampaign: { findUnique: vi.fn(async () => null) },
  };
  return {
    etat,
    prisma,
    reviewArticle: vi.fn<(...a: unknown[]) => unknown>(),
    queueAdd: vi.fn(async () => ({})),
    enqueuePublish: vi.fn(async (..._a: unknown[]) => undefined),
  };
});

vi.mock("@/server/content-gen/alertes-budget", () => ({
  signalerBudget: vi.fn(async () => "envoye"),
  leverBudget: vi.fn(async () => false),
}));
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("bullmq", () => {
  class Worker {
    constructor(_n: string, proc: (job: unknown) => Promise<unknown>) {
      h.etat.processeur = proc;
    }
    on() {
      return this;
    }
    close() {
      return Promise.resolve();
    }
  }
  class Queue {
    add(...a: unknown[]) {
      return (h.queueAdd as (...x: unknown[]) => unknown)(...a);
    }
  }
  class UnrecoverableError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError: class extends Error {} };
});
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
  persistContentGenConfig: vi.fn(async () => undefined),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (cle: string, def: unknown) =>
    cle === "quality_loop"
      ? { ...(def as object), enabled: true, monthlyBudgetCapUsd: 1000, maxAttemptsAuto: 3 }
      : def,
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/reviewer/llm-judge", () => ({
  reviewArticle: (...a: unknown[]) => h.reviewArticle(...a),
  formatJudgeFeedback: () => "retours du juge",
  JUDGE_THRESHOLDS: { PUBLISH_MIN: 8.5, IMPROVE_MIN: 6 },
}));
vi.mock("@/server/content-gen/publication/enfiler-publication", () => ({
  enqueuePublish: (...a: unknown[]) => h.enqueuePublish(...a),
}));
vi.mock("@/server/content-gen/queue/job-options", () => ({ CONTENT_GEN_JOB_OPTIONS: {} }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => undefined) }));
vi.mock("./../lib-pause-coupe-circuit", () => ({ reporterPourCoupeCircuit: vi.fn() }));
vi.mock("@/server/content-gen/quality/judge-outcome", () => ({
  resolveJudgeOutcome: ({ verdict }: { verdict: string }) =>
    verdict === "publish" ? "approved" : "quality_improving",
}));
vi.mock("@/server/content-gen/quality/relecture-journee-ia", () => ({
  statutApresJugeJourneeIA: (issue: string) => issue,
}));
vi.mock("@/server/content-gen/plan-365/publication-auto", () => ({
  verifierConditionsAvantPorte: () => ({ autorise: false }),
}));

import { startQualityImproverWorker } from "../content-quality-improver-worker";

const DEBUT = new Date("2026-01-01T10:00:00Z");
function lancer() {
  startQualityImproverWorker();
  return h.etat.processeur!({ data: { contentGenJobId: "job-1", previousScore: 50 } });
}
const juge = (verdict: string) => ({
  verdict,
  globalScore: 9,
  dimensions: {},
  issues: [],
  coutUsd: 0,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.ligne = {
    id: "job-1",
    status: "quality_improving",
    startedAt: DEBUT,
    qualityImprovementAttempts: 0,
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: { primaryKeyword: "ia pme" },
    outputJsonRaw: { title: "Titre de test", bodyHtml: "<p>Corps de test.</p>" },
    doctrineCheckPassed: true,
    qualityScore: 80,
    campaignId: null,
  };
  h.reviewArticle.mockResolvedValue(juge("improve"));
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
});

describe("boucle qualité d'un job annulé", () => {
  it("8. annulation avant le juge : le juge n'est pas appelé", async () => {
    Object.assign(h.etat.ligne!, { status: "cancelled" });
    await lancer();
    expect(h.reviewArticle).not.toHaveBeenCalled();
    expect(h.prisma.contentGenJob.updateMany).not.toHaveBeenCalled();
    expect(h.etat.ligne!["status"]).toBe("cancelled");
  });

  it("9. annulation pendant le juge : ni statut, ni mise en file, ni fiche, ni publication", async () => {
    h.reviewArticle.mockImplementation(async () => {
      h.etat.ligne!["status"] = "cancelled";
      return juge("publish");
    });
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("cancelled");
    expect(h.etat.ligne!["qualityImprovementAttempts"]).toBe(0);
    expect(h.queueAdd).not.toHaveBeenCalled();
    expect(h.prisma.reviewQueue.upsert).not.toHaveBeenCalled();
    expect(h.enqueuePublish).not.toHaveBeenCalled();
  });

  it("9bis. verdict « improve » rendu pendant l'annulation : aucun enfilage de régénération", async () => {
    h.reviewArticle.mockImplementation(async () => {
      h.etat.ligne!["status"] = "cancelled";
      return juge("improve");
    });
    await lancer();
    expect(h.reviewArticle).toHaveBeenCalledTimes(1);
    expect(h.queueAdd).not.toHaveBeenCalled();
    expect(h.etat.ligne!["status"]).toBe("cancelled");
    expect(h.etat.ligne!["qualityImprovementAttempts"]).toBe(0);
  });

  it("non-régression : verdict « improve » sur un job normal : un seul enfilage, tentative +1", async () => {
    h.reviewArticle.mockResolvedValue(juge("improve"));
    await lancer();
    expect(h.queueAdd).toHaveBeenCalledTimes(1);
    expect(h.queueAdd).toHaveBeenCalledWith(
      "generate",
      expect.objectContaining({ contentGenJobId: "job-1" }),
      { jobId: "content-gen-improve-1-job-1" },
    );
    expect(h.etat.ligne!["qualityImprovementAttempts"]).toBe(1);
    expect(h.etat.ligne!["status"]).toBe("quality_improving");
  });
});

describe("boucle qualité d'un article de campagne arrêtée", () => {
  it.each([
    ["en pause", { status: "paused", archivedAt: null }],
    ["annulée", { status: "cancelled", archivedAt: null }],
    ["archivée", { status: "running", archivedAt: DEBUT }],
  ])("campagne %s : le juge payant n'est pas appelé", async (_n, campagne) => {
    h.etat.ligne!["campaignId"] = "c1";
    h.prisma.coverageCampaign.findUnique.mockResolvedValue(campagne as never);
    await lancer();
    expect(h.reviewArticle).not.toHaveBeenCalled();
    expect(h.queueAdd).not.toHaveBeenCalled();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
  });
});
