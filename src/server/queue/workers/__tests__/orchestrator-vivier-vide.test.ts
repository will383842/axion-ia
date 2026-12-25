/**
 * F120 — vivier de mots-clés vide : l'orchestrateur ne recrée plus de blog_article
 * pour une campagne dont un job a été annulé pour vivier épuisé depuis le début du jour de Paris.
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
  readKillSwitchFailSafe: vi.fn(async () => ({ active: false })),
}));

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

import { MESSAGE_VIVIER_EPUISE } from "@/server/content-gen/lib/vivier-epuise";
import { startOrchestratorWorker } from "../content-orchestrator-worker";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const MOCK_JOB = { id: "job-1", data: { trigger: "cron-15min" } } as Job;

function makeCampaign(
  overrides: Partial<{
    id: string;
    name: string;
    status: string;
    scope: string;
    serviceSector: null;
    anchorVilleSlugs: string[];
    anchorDepartementCodes: string[];
    anchorRegionSlugs: string[];
    totalTargetCount: number;
    generatedCount: number;
    typeDistribution: Record<string, number>;
    contentTypeWeights: Record<string, number> | null;
    audienceMix: Record<string, number>;
    searchIntentMix: null;
    cityProcessingMode: string;
    currentCityIndex: number | null;
    endDate: Date | null;
    qualityImprovedCount: number;
    publishedCount: number;
    failedCount: number;
    startedAt: null;
    completedAt: null;
    pausedAt: null;
    createdAt: Date;
    createdBy: null;
    estimatedCostUsd: null;
    estimatedDurationMinutes: null;
    startDate: null;
    recurringSchedule: null;
    completedReason: null;
  }> = {},
) {
  return {
    id: "campaign-1",
    name: "Test Campaign",
    status: "running",
    scope: "ville",
    serviceSector: null,
    anchorVilleSlugs: ["paris", "lyon", "marseille"],
    anchorDepartementCodes: [],
    anchorRegionSlugs: [],
    totalTargetCount: 30,
    generatedCount: 0,
    typeDistribution: { landing_ville: 100 },
    contentTypeWeights: null,
    audienceMix: { "PME:entreprise_privee": 100 },
    searchIntentMix: null,
    cityProcessingMode: "sequential",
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
    ...overrides,
  };
}

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  readConfigMock.mockImplementation(async (key: string) => {
    if (key === "kill_switch") return { active: false };
    if (key === "batches") return { workersConcurrency: 3 };
    return {};
  });
  campaignUpdateMock.mockResolvedValue({ id: "campaign-1" });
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
  alertCampaignDoneMock.mockResolvedValue(undefined);
});

function getProcessor() {
  startOrchestratorWorker();
  return capturedProcessor.fn!;
}

/** Routeur : le comptage « vivier vide » se reconnaît à son errorMessage. */
function routeVivier(opts: {
  vivierVide: boolean | "erreur";
  createdToday?: number;
  cityCreated?: number;
}) {
  contentGenJobCountMock.mockImplementation(async (args: unknown) => {
    const where = (args as { where?: Record<string, unknown> } | undefined)?.where ?? {};
    if ("errorMessage" in where) {
      if (opts.vivierVide === "erreur") throw new Error("base injoignable");
      return opts.vivierVide ? 1 : 0;
    }
    if ("anchorVilleSlug" in where && (where.status as { in?: string[] } | undefined)?.in) return 0;
    if ("anchorVilleSlug" in where) return opts.cityCreated ?? 0;
    if ("createdAt" in where) return opts.createdToday ?? 0;
    return 0;
  });
}

function typesCrees(): string[] {
  return contentGenJobCreateMock.mock.calls.map(
    (c) => (c[0] as { data: { contentType: string } }).data.contentType,
  );
}

const MIXTE = { blog_article: 60, guide_pilier: 40 };

describe("F120 — orchestrateur et vivier de mots-clés vide", () => {
  it("campagne 100 % blog_article, vivier vide aujourd'hui : aucun job créé (parallèle)", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "parallel", typeDistribution: { blog_article: 100 } }),
    ]);
    routeVivier({ vivierVide: true });
    await getProcessor()(MOCK_JOB);
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(campaignUpdateMock).not.toHaveBeenCalled();
  });

  it("campagne 100 % blog_article, vivier vide : aucun job, index de ville inchangé (séquentiel)", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "sequential", typeDistribution: { blog_article: 100 } }),
    ]);
    routeVivier({ vivierVide: true });
    await getProcessor()(MOCK_JOB);
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(campaignUpdateMock).not.toHaveBeenCalled();
  });

  it("campagne mixte, vivier vide : seulement les autres types (parallèle)", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "parallel", typeDistribution: MIXTE }),
    ]);
    routeVivier({ vivierVide: true });
    await getProcessor()(MOCK_JOB);
    const types = typesCrees();
    expect(types.length).toBeGreaterThan(0);
    expect(types.every((t) => t !== "blog_article")).toBe(true);
  });

  it("campagne mixte, vivier vide : seulement les autres types (séquentiel)", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "sequential", typeDistribution: MIXTE }),
    ]);
    routeVivier({ vivierVide: true });
    await getProcessor()(MOCK_JOB);
    const types = typesCrees();
    expect(types.length).toBeGreaterThan(0);
    expect(types.every((t) => t !== "blog_article")).toBe(true);
  });

  it("job annulé pour une autre raison (ou hier) : rien ne change, blog_article reprend", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "parallel", typeDistribution: { blog_article: 100 } }),
    ]);
    routeVivier({ vivierVide: false });
    await getProcessor()(MOCK_JOB);
    expect(typesCrees().length).toBeGreaterThan(0);
    expect(typesCrees().every((t) => t === "blog_article")).toBe(true);
  });

  it("une seule requête vivier par campagne et par tick, avec le bon filtre", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "parallel", typeDistribution: MIXTE }),
    ]);
    routeVivier({ vivierVide: true });
    await getProcessor()(MOCK_JOB);
    const requetes = contentGenJobCountMock.mock.calls
      .map((c) => (c[0] as { where: Record<string, unknown> }).where)
      .filter((w) => "errorMessage" in w);
    expect(requetes).toHaveLength(1);
    expect(requetes[0]).toMatchObject({
      campaignId: "campaign-1",
      contentType: "blog_article",
      status: "cancelled",
      errorMessage: MESSAGE_VIVIER_EPUISE,
    });
    expect(requetes[0]!.createdAt).toHaveProperty("gte");
  });

  it("lecture en échec : comportement actuel inchangé (blog_article enfilé)", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ cityProcessingMode: "parallel", typeDistribution: { blog_article: 100 } }),
    ]);
    routeVivier({ vivierVide: "erreur" });
    await getProcessor()(MOCK_JOB);
    expect(typesCrees().length).toBeGreaterThan(0);
  });
});
