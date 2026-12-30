/** Orchestrateur : campagne à liste de titres (Journée IA). */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Job } from "bullmq";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const campaignFindManyMock = vi.fn();
const campaignUpdateMock = vi.fn();
const campaignUpdateManyMock = vi.fn();
const configFindUniqueMock = vi.fn();
const contentGenJobCreateMock = vi.fn();
const contentGenJobCountMock = vi.fn();
const contentGenJobGroupByMock = vi.fn();
const contentGenJobAggregateMock = vi.fn();
const cityGenerationOrderFindManyMock = vi.fn();
const readConfigMock = vi.fn();
const captureWorkerErrorMock = vi.fn();
const countConsumedTodayMock = vi.fn();
// Minuit de Paris (hiver) : distinct de minuit UTC, pour prouver que le jour de Paris est utilisé.
const DEBUT_JOUR_PARIS = new Date("2026-12-17T23:00:00.000Z");
const alertCampaignDoneMock = vi.fn();

const capturedProcessor: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };

vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findMany: (args: unknown) => campaignFindManyMock(args),
      update: (args: unknown) => campaignUpdateMock(args),
      updateMany: (args: unknown) => campaignUpdateManyMock(args),
    },
    contentGenJob: {
      create: (args: unknown) => contentGenJobCreateMock(args),
      count: (args: unknown) => contentGenJobCountMock(args),
      groupBy: () => contentGenJobGroupByMock(),
      aggregate: () => contentGenJobAggregateMock(),
    },
    contentGenConfig: {
      findUnique: (args: unknown) => configFindUniqueMock(args),
    },
    cityGenerationOrder: {
      findMany: () => cityGenerationOrderFindManyMock(),
    },
  },
}));

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: (key: string) => readConfigMock(key),
}));

// `computeCampaignTickBudget` n'est PAS mocké : c'est la logique de rythme
// corrigée le 2026-08-15, on veut la tester pour de vrai. `msSinceStartOfDay`
// est figé à 900 000 ms = 15 min = exactement un tick après minuit, ce qui rend
// les budgets attendus lisibles (1/96ᵉ de la cible du jour).
vi.mock("@/server/content-gen/scheduler/anti-burst", async () => {
  const actual = await vi.importActual<typeof import("@/server/content-gen/scheduler/anti-burst")>(
    "@/server/content-gen/scheduler/anti-burst",
  );
  return {
    ...actual,
    computeAntiBurstSchedule: vi.fn(() => []),
    msSinceStartOfDay: vi.fn(() => 900_000),
  };
});

// Le jour du plan est celui de Paris (`plan-365/jour`) : figé lui aussi à 15 min après minuit.
vi.mock("@/server/content-gen/plan-365/jour", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/plan-365/jour")>()),
  msDepuisDebutJourParis: vi.fn(() => 900_000),
  debutJourParis: vi.fn(() => DEBUT_JOUR_PARIS),
}));

// Reprise du retard (2026-08-15) — hors sujet ici : neutralisée.
vi.mock("@/server/content-gen/recovery/backlog-recovery", async (importOriginal) => ({
  // La clause de comptage `requeuedTodayWhere` est PURE : on garde la vraie,
  // sinon le mock ferait passer l'orchestrateur sur une fonction absente
  // (fantôme du 2026-09-02).
  ...(await importOriginal<typeof import("@/server/content-gen/recovery/backlog-recovery")>()),
  countConsumedToday: (debut: Date) => countConsumedTodayMock(debut),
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
    contentTypeWeights: null;
    audienceMix: Record<string, number>;
    searchIntentMix: null;
    cityProcessingMode: string;
    currentCityIndex: number | null;
    endDate: Date | null;
    dailyArticles: number;
    villeScopeMode: string;
    customVilleSlugs: string[];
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
    anchorVilleSlugs: ["paris", "lyon"],
    anchorDepartementCodes: [],
    anchorRegionSlugs: [],
    totalTargetCount: 500,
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
    ...overrides,
  };
}

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  countConsumedTodayMock.mockResolvedValue({ createdToday: 0, requeuedToday: 0, consumedToday: 0 });
  process.env.REDIS_URL = "redis://test.invalid:6379";
  readConfigMock.mockImplementation(async (key: string) => {
    if (key === "kill_switch") return { active: false };
    if (key === "batches") return { workersConcurrency: 3 };
    // Plafond global volontairement large par défaut : les scénarios de ce
    // fichier testent le RYTHME propre à la campagne. Le plafond global a son
    // propre scénario (P0ter), où il est ramené à sa valeur réelle.
    if (key === "daily_generation_cap") return { maxPerDay: 100_000 };
    // C2 : relecture obligatoire plafonne la génération à 3/jour ; ces scénarios testent le
    // rythme de la campagne, donc on lève le plafond C2 (retour arrière explicite).
    if (key === "policies") return { publicationSansRelectureAutorisee: true };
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
  configFindUniqueMock.mockResolvedValue(null);
  campaignUpdateManyMock.mockResolvedValue({ count: 1 });
});

function getProcessor() {
  startOrchestratorWorker();
  return capturedProcessor.fn!;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

const TITRES = ["Premier titre imposé", "Deuxième titre imposé", "Troisième titre imposé"];
const liste = () => ({ value: { version: 1, offre: "Journée IA", titres: TITRES } });

function aTitres(extra: Record<string, unknown> = {}) {
  return {
    ...makeCampaign({
      id: "titres-1",
      name: "Journée IA",
      totalTargetCount: 3,
      dailyArticles: 192,
    }),
    contentTypeWeights: { blog_from_title: 100 },
    ...extra,
  };
}
const charges = () =>
  contentGenJobCreateMock.mock.calls.map(
    (c) => (c[0] as { data: { campaignId: string; inputPayload: Record<string, unknown> } }).data,
  );
const incrementations = () => campaignUpdateManyMock.mock.calls.map((c) => c[0]);

describe("campagne à titres", () => {
  it("2 par passage : titres 1 et 2, puis 3 ; titre, mot-clé et offre imposés", async () => {
    configFindUniqueMock.mockResolvedValue(liste());
    campaignFindManyMock.mockResolvedValue([aTitres()]);
    const fn = getProcessor();
    await fn(MOCK_JOB);
    expect(charges().map((d) => d.inputPayload["title"])).toEqual(TITRES.slice(0, 2));
    expect(charges()[0]!.inputPayload).toMatchObject({
      primaryKeyword: TITRES[0],
      offre: "Journée IA",
      slotIndex: 0,
    });
    expect(charges()[0]!.inputPayload["allowKeywordIntent"]).toBe(false);
    expect(incrementations()).toEqual([
      { where: { id: "titres-1", generatedCount: 0 }, data: { generatedCount: 2 } },
    ]);

    contentGenJobCreateMock.mockClear();
    campaignFindManyMock.mockResolvedValue([aTitres({ generatedCount: 2 })]);
    await fn(MOCK_JOB);
    expect(charges().map((d) => d.inputPayload["title"])).toEqual([TITRES[2]]);
  });

  // Dernier filet si le total dépassait la liste : jamais plus d'articles que de titres.
  it.each([
    [2, [TITRES[2]]],
    [3, []],
  ])("total 50, 3 titres, %i déjà en file : bornée à la liste", async (deja, attendus) => {
    configFindUniqueMock.mockResolvedValue(liste());
    campaignFindManyMock.mockResolvedValue([
      aTitres({ totalTargetCount: 50, generatedCount: deja }),
    ]);
    await getProcessor()(MOCK_JOB);
    expect(charges().map((d) => d.inputPayload["title"])).toEqual(attendus);
  });

  it.each([
    ["liste abîmée", () => configFindUniqueMock.mockResolvedValue({ value: { titres: 1 } })],
    [
      "liste vide",
      () =>
        configFindUniqueMock.mockResolvedValue({
          value: { version: 1, offre: null, titres: [] },
        }),
    ],
    ["lecture en panne", () => configFindUniqueMock.mockRejectedValue(new Error("base"))],
  ])("%s : aucun travail, la campagne suivante est servie", async (_n, preparer) => {
    preparer();
    campaignFindManyMock.mockResolvedValue([
      aTitres(),
      makeCampaign({ id: "ordinaire", dailyArticles: 96, customVilleSlugs: ["paris"] }),
    ]);
    await getProcessor()(MOCK_JOB);
    expect(charges().map((d) => d.campaignId)).toEqual(["ordinaire"]);
    expect(captureWorkerErrorMock).toHaveBeenCalled();
  });

  it("création ratée : arrêt, puis reprise au même titre", async () => {
    configFindUniqueMock.mockResolvedValue(liste());
    campaignFindManyMock.mockResolvedValue([aTitres()]);
    contentGenJobCreateMock.mockRejectedValueOnce(new Error("base indisponible"));
    const fn = getProcessor();
    await fn(MOCK_JOB);
    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
    expect(campaignUpdateManyMock).not.toHaveBeenCalled();

    contentGenJobCreateMock.mockClear();
    await fn(MOCK_JOB);
    expect(charges()[0]!.inputPayload["title"]).toBe(TITRES[0]);
  });

  it("blog_from_title SANS liste : comportement inchangé", async () => {
    campaignFindManyMock.mockResolvedValue([aTitres({ dailyArticles: 96 })]);
    await getProcessor()(MOCK_JOB);
    expect(charges()).toHaveLength(1);
    expect(charges()[0]!.inputPayload).not.toHaveProperty("title");
  });

  it("campagne ordinaire : charge utile inchangée, aucune lecture de liste", async () => {
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ dailyArticles: 96, customVilleSlugs: ["paris"] }),
    ]);
    await getProcessor()(MOCK_JOB);
    expect(configFindUniqueMock).not.toHaveBeenCalled();
    expect(charges()[0]!.inputPayload).toEqual({
      campaignName: "Test Campaign",
      slotIndex: 0,
      plafondJobUsd: 3,
    });
  });
});
