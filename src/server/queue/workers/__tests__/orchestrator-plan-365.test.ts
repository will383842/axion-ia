/**
 * Plan 365 — branchement dans le tick de l'orchestrateur (PROD-365-BRANCHEMENT.md § 4.4, tests 24-26).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Job } from "bullmq";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const campaignFindManyMock = vi.fn();
const campaignUpdateMock = vi.fn();
const contentGenJobCreateMock = vi.fn();
const contentGenJobCountMock = vi.fn();
const contentGenJobGroupByMock = vi.fn();
const contentGenJobAggregateMock = vi.fn();
const cityGenerationOrderFindManyMock = vi.fn();
const readConfigMock = vi.fn();
const captureWorkerErrorMock = vi.fn();
const alertCampaignDoneMock = vi.fn();
const tickPlanMock = vi.fn();
const killSwitchMock = vi.fn(
  async () => ({ active: false }) as { active: boolean; reason?: string },
);
const ordre: string[] = [];

const capturedProcessor: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };

vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findMany: () => campaignFindManyMock(),
      update: (args: unknown) => campaignUpdateMock(args),
    },
    contentGenJob: {
      create: (args: unknown) => contentGenJobCreateMock(args),
      // count is called multiple times — first call is for pending in sequential, others for complete/failed
      count: (args: unknown) => contentGenJobCountMock(args),
      groupBy: () => contentGenJobGroupByMock(),
      aggregate: () => contentGenJobAggregateMock(),
    },
    cityGenerationOrder: {
      findMany: () => cityGenerationOrderFindManyMock(),
    },
  },
}));

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: (key: string) => readConfigMock(key),
}));

vi.mock("@/server/content-gen/scheduler/anti-burst", async () => {
  const actual = await vi.importActual<typeof import("@/server/content-gen/scheduler/anti-burst")>(
    "@/server/content-gen/scheduler/anti-burst",
  );
  return {
    ...actual,
    computeAntiBurstSchedule: vi.fn(() => []),
    // Milieu de journée : le budget de tick n'est pas le sujet de ce fichier, on
    // veut juste qu'il soit non nul pour observer le séquencement des villes.
    msSinceStartOfDay: vi.fn(() => 43_200_000),
  };
});

// Reprise du retard (2026-08-15) — hors sujet ici : neutralisée.
vi.mock("@/server/content-gen/recovery/backlog-recovery", async (importOriginal) => ({
  // La clause de comptage `requeuedTodayWhere` est PURE : on garde la vraie,
  // sinon le mock ferait passer l'orchestrateur sur une fonction absente
  // (fantôme du 2026-09-02).
  ...(await importOriginal<typeof import("@/server/content-gen/recovery/backlog-recovery")>()),
  DEFAULT_RECOVERY_SETTINGS: {
    enabled: false,
    maxPerTick: 0,
    maxPerDay: 0,
    maxRetries: 3,
    stuckAfterMinutes: 60,
  },
  drainFailedJobs: vi.fn(async () => ({ requeued: 0, skipped: 0 })),
  sweepStuckJobs: vi.fn(async () => ({ requeued: 0, skipped: 0 })),
  sweepStrandedQualityJobs: vi.fn(async () => ({ requeued: 0, skipped: 0 })),
}));

vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: () => killSwitchMock(),
}));

vi.mock("@/server/content-gen/plan-365/plan-365", () => ({
  tickPlan365: (...a: unknown[]) => tickPlanMock(...a),
}));
vi.mock("@/server/content-gen/plan-365/plan-365-io", () => ({
  creerPortsPlan365: () => ({ ports: true }),
}));
vi.mock("@/server/content-gen/plan-365/plan-complet", () => ({ PLAN_COMPLET: [{ id: "E01" }] }));

vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertCampaignDone: (...args: unknown[]) => alertCampaignDoneMock(...args),
}));

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: (...args: unknown[]) => captureWorkerErrorMock(...args),
}));

vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: vi.fn().mockResolvedValue({ id: "bull-job-1" }),
  })),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Worker: vi.fn().mockImplementation((_name: string, fn: any) => {
    capturedProcessor.fn = fn;
    return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
  }),
}));

// ─── Import worker after mocks ────────────────────────────────────────────────

import { startOrchestratorWorker } from "../content-orchestrator-worker";

const MOCK_JOB = { id: "job-1", data: { trigger: "cron-15min" } } as Job;

function campagne() {
  return {
    id: "c1",
    name: "C",
    status: "running",
    scope: "ville",
    serviceSector: null,
    anchorVilleSlugs: ["paris"],
    anchorDepartementCodes: [],
    anchorRegionSlugs: [],
    totalTargetCount: 30,
    generatedCount: 0,
    typeDistribution: { landing_ville: 100 },
    contentTypeWeights: null,
    audienceMix: { "PME:entreprise_privee": 100 },
    searchIntentMix: null,
    cityProcessingMode: "parallel",
    currentCityIndex: null,
    endDate: null,
    dailyArticles: 30,
    villeScopeMode: "custom_subset",
    customVilleSlugs: [],
    qualityImprovedCount: 0,
    publishedCount: 0,
    failedCount: 0,
    startedAt: null,
    completedAt: null,
    pausedAt: null,
    createdAt: new Date(),
    createdBy: null,
    estimatedCostUsd: null,
    estimatedDurationMinutes: null,
    startDate: null,
    recurringSchedule: null,
    completedReason: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  ordre.length = 0;
  process.env.REDIS_URL = "redis://test.invalid:6379";
  killSwitchMock.mockImplementation(async () => {
    ordre.push("killswitch");
    return { active: false };
  });
  tickPlanMock.mockImplementation(async () => {
    ordre.push("plan");
    return { issue: "eteint", placesConsommees: 0 };
  });
  readConfigMock.mockImplementation(async (key: string) => {
    if (key === "batches") return { workersConcurrency: 3 };
    return {};
  });
  contentGenJobCreateMock.mockResolvedValue({
    id: "job-new",
    contentType: "landing_ville",
    targetSearchIntent: "local",
    inputPayload: {},
  });
  contentGenJobCountMock.mockResolvedValue(0);
  contentGenJobGroupByMock.mockResolvedValue([]);
  contentGenJobAggregateMock.mockResolvedValue({ _sum: { costUsd: 0 }, _avg: { qualityScore: 0 } });
  cityGenerationOrderFindManyMock.mockResolvedValue([]);
  campaignFindManyMock.mockResolvedValue([]);
  campaignUpdateMock.mockResolvedValue({ id: "c1" });
});

function processeur() {
  startOrchestratorWorker();
  return capturedProcessor.fn!;
}

describe("Orchestrateur — plan 365", () => {
  it("24 : appelle tickPlan365 APRÈS le kill switch, avec globalRoom, même sans campagne", async () => {
    await processeur()(MOCK_JOB);
    expect(ordre).toEqual(["killswitch", "plan"]);
    expect(tickPlanMock).toHaveBeenCalledTimes(1);
    const [ports, plan, places] = tickPlanMock.mock.calls[0]!;
    expect(ports).toEqual({ ports: true });
    expect(plan).toEqual([{ id: "E01" }]);
    expect(typeof places).toBe("number");
    expect(Number.isNaN(places)).toBe(false);
  });

  it("24 : la place prise par le plan est retirée du budget des campagnes", async () => {
    // Sans plan : combien de places les campagnes ont-elles ?
    campaignFindManyMock.mockResolvedValue([campagne()]);
    await processeur()(MOCK_JOB);
    const sans = contentGenJobCreateMock.mock.calls.length;
    expect(sans).toBeGreaterThanOrEqual(1);

    vi.clearAllMocks();
    contentGenJobCreateMock.mockResolvedValue({
      id: "job-new",
      contentType: "landing_ville",
      targetSearchIntent: "local",
      inputPayload: {},
    });
    tickPlanMock.mockResolvedValue({ issue: "enfile", placesConsommees: 1, id: "E01" });
    killSwitchMock.mockResolvedValue({ active: false });
    campaignFindManyMock.mockResolvedValue([campagne()]);
    await processeur()(MOCK_JOB);
    const avec = contentGenJobCreateMock.mock.calls.length;
    // Une place prise par le plan = une place de moins pour les campagnes (partage, pas ajout).
    expect(avec).toBe(sans - 1);
  });

  it("25 : kill switch actif → tickPlan365 jamais appelé", async () => {
    killSwitchMock.mockImplementation(async () => ({ active: true, reason: "test" }));
    await processeur()(MOCK_JOB);
    expect(tickPlanMock).not.toHaveBeenCalled();
  });

  it("26 : une exception dans tickPlan365 n'empêche pas le traitement des campagnes", async () => {
    tickPlanMock.mockRejectedValue(new Error("boom"));
    campaignFindManyMock.mockResolvedValue([campagne()]);
    await expect(processeur()(MOCK_JOB)).resolves.toBeUndefined();
    expect(campaignFindManyMock).toHaveBeenCalled();
    // D5 : l'échec du plan est remonté à Sentry, pas seulement journalisé.
    expect(captureWorkerErrorMock).toHaveBeenCalledTimes(1);
    expect(captureWorkerErrorMock.mock.calls[0]![3]).toEqual(new Error("boom"));
  });
});
