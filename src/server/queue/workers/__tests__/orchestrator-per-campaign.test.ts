/**
 * Sprint v7 Phase 4 — orchestrator per-campaign dailyArticles budget.
 * 5 scénarios :
 *  P1. dailyArticles=96 → 1 job/tick (ceil(96/96)=1)
 *  P2. dailyArticles=192 → 2 jobs/tick (ceil(192/96)=2)
 *  P3. custom_subset avec slugs → utilise customVilleSlugs
 *  P4. custom_subset vide → fallback anchorVilleSlugs
 *  P5. global_queue sans anchors → query CityGenerationOrder
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Job } from "bullmq";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const campaignFindManyMock = vi.fn();
const campaignUpdateMock = vi.fn();
const campaignUpdateManyMock = vi.fn();
const contentGenJobCreateMock = vi.fn();
const contentGenJobFindManyMock = vi.fn();
const sweepStuckJobsMock = vi.fn();
const drainFailedJobsMock = vi.fn();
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
      findMany: (args: unknown) => contentGenJobFindManyMock(args),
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
  drainFailedJobs: (...a: unknown[]) => drainFailedJobsMock(...a),
  sweepStuckJobs: (...a: unknown[]) => sweepStuckJobsMock(...a),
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
  campaignUpdateManyMock.mockResolvedValue({ count: 1 });
  contentGenJobCreateMock.mockResolvedValue({
    id: "job-new",
    contentType: "landing_ville",
    targetSearchIntent: "local",
    inputPayload: {},
  });
  contentGenJobCountMock.mockResolvedValue(0);
  contentGenJobFindManyMock.mockResolvedValue([]);
  sweepStuckJobsMock.mockResolvedValue({ requeued: 0, skipped: 0 });
  drainFailedJobsMock.mockResolvedValue({ requeued: 0, skipped: 0 });
  contentGenJobGroupByMock.mockResolvedValue([]);
  contentGenJobAggregateMock.mockResolvedValue({ _sum: { costUsd: 0 }, _avg: { qualityScore: 0 } });
  cityGenerationOrderFindManyMock.mockResolvedValue([]);
  alertCampaignDoneMock.mockResolvedValue(undefined);
});

/** Lignes rendues par la lecture des reportés pour budget, aucun encore commencé. */
function reportesEnAttente(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `r${i}`,
    contentType: "landing_ville",
    startedAt: null,
  }));
}

function getProcessor() {
  startOrchestratorWorker();
  return capturedProcessor.fn!;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("Orchestrator — per-campaign dailyArticles budget (Phase 4)", () => {
  // Régression 2026-08-15 — l'ancienne formule `max(1, ceil(daily/96))` ne
  // regardait jamais ce qui avait déjà été créé dans la journée : le plancher à 1
  // faisait enfiler un job à chacun des 96 ticks, soit ~96 jobs/jour quelle que
  // soit la cible (mesuré en prod : ~88/jour pour une campagne réglée à 20).
  it("P0: cible du jour déjà tenue → aucun job enfilé (garde anti-dépassement)", async () => {
    const campaign = makeCampaign({
      dailyArticles: 20,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);
    // 20 jobs déjà créés aujourd'hui pour cette campagne = la cible entière.
    contentGenJobCountMock.mockResolvedValue(20);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  it("le jour compté est celui de Paris : plafond global ET compte de la campagne", async () => {
    const campaign = makeCampaign({
      dailyArticles: 96,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(countConsumedTodayMock).toHaveBeenCalledWith(DEBUT_JOUR_PARIS);
    const debuts = contentGenJobCountMock.mock.calls
      .map((c) => (c[0] as { where?: { createdAt?: { gte?: Date } } }).where?.createdAt?.gte)
      .filter((d): d is Date => d instanceof Date);
    expect(debuts.length).toBeGreaterThan(0);
    expect(debuts.every((d) => d.getTime() === DEBUT_JOUR_PARIS.getTime())).toBe(true);
  });

  it("P0bis: en avance sur la courbe du jour → rien enfilé ce tick", async () => {
    const campaign = makeCampaign({
      dailyArticles: 96,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);
    // À 15 min (1/96ᵉ de la journée) la courbe idéale vaut 1 ; 5 déjà créés → 0.
    contentGenJobCountMock.mockResolvedValue(5);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  // Décision Will 2026-08-15 — le plafond quotidien porte sur le TOTAL (neuf +
  // relances), pas sur chaque canal séparément. Avant, la reprise du retard
  // (40/j) et la production neuve (20/j) s'additionnaient à 60/j.
  it("P0ter: plafond quotidien global atteint → aucune production neuve", async () => {
    const campaign = makeCampaign({
      dailyArticles: 96,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);
    readConfigMock.mockImplementation(async (key: string) => {
      if (key === "kill_switch") return { active: false };
      if (key === "batches") return { workersConcurrency: 3 };
      if (key === "daily_generation_cap") return { maxPerDay: 20 };
      if (key === "policies") return { publicationSansRelectureAutorisee: true };
      return {};
    });
    // 20 jobs déjà consommés aujourd'hui = le plafond global entier. Le rythme
    // propre de la campagne autoriserait pourtant encore un job à ce tick.
    contentGenJobCountMock.mockResolvedValue(20);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  it("P0quater: le plafond global prime sur le rythme de la campagne", async () => {
    // Une campagne réglée à 192/jour voudrait 2 jobs à ce tick ; le plafond
    // global de 20/jour n'en autorise qu'un seul quinze minutes après minuit.
    const campaign = makeCampaign({
      dailyArticles: 192,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);
    readConfigMock.mockImplementation(async (key: string) => {
      if (key === "kill_switch") return { active: false };
      if (key === "batches") return { workersConcurrency: 3 };
      if (key === "daily_generation_cap") return { maxPerDay: 20 };
      return {};
    });
    contentGenJobCountMock.mockResolvedValue(0);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
  });

  it("10 reportés pour budget et plafond 15 : 5 créations au plus, même en fin de journée", async () => {
    const jour = await import("@/server/content-gen/plan-365/jour");
    vi.mocked(jour.msDepuisDebutJourParis).mockReturnValueOnce(24 * 3_600_000);
    campaignFindManyMock.mockResolvedValue([
      makeCampaign({ dailyArticles: 96 * 20, customVilleSlugs: ["paris"] }),
    ]);
    readConfigMock.mockImplementation(async (key: string) => {
      if (key === "daily_generation_cap") return { maxPerDay: 15 };
      if (key === "policies") return { publicationSansRelectureAutorisee: true };
      return {};
    });
    contentGenJobFindManyMock.mockResolvedValue(reportesEnAttente(10));

    await getProcessor()(MOCK_JOB);

    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(5);
  });

  it("reportés qui remplissent le plafond : le balayage garde sa place pour les remettre en file", async () => {
    const jour = await import("@/server/content-gen/plan-365/jour");
    vi.mocked(jour.msDepuisDebutJourParis).mockReturnValueOnce(24 * 3_600_000);
    campaignFindManyMock.mockResolvedValue([]);
    readConfigMock.mockImplementation(async (key: string) => {
      if (key === "daily_generation_cap") return { maxPerDay: 15 };
      if (key === "policies") return { publicationSansRelectureAutorisee: true };
      if (key === "backlog_recovery") return { enabled: true, shareOfDailyCap: 0.5 };
      return {};
    });
    contentGenJobFindManyMock.mockResolvedValue(reportesEnAttente(20));

    await getProcessor()(MOCK_JOB);

    expect(sweepStuckJobsMock.mock.calls[0]?.[3]).toMatchObject({ place: 15 });
  });

  it.each([
    // plafond, reportés, balayage des autres figés, place gardée aux reportés, échecs relancés
    [1, 1, 0, 1, 0],
    [15, 15, 0, 15, 0],
    [15, 12, 3, 15, 3],
  ])(
    "plafond %i et %i reportés : autres figés %i, gardés %i, échecs relancés %i",
    async (cap, reportes, balayage, gardes, echecs) => {
      const jour = await import("@/server/content-gen/plan-365/jour");
      vi.mocked(jour.msDepuisDebutJourParis).mockReturnValueOnce(24 * 3_600_000);
      campaignFindManyMock.mockResolvedValue([]);
      readConfigMock.mockImplementation(async (key: string) => {
        if (key === "daily_generation_cap") return { maxPerDay: cap };
        if (key === "policies") return { publicationSansRelectureAutorisee: true };
        if (key === "backlog_recovery") return { enabled: true, shareOfDailyCap: 0.5 };
        return {};
      });
      contentGenJobFindManyMock.mockResolvedValue(reportesEnAttente(reportes));

      await getProcessor()(MOCK_JOB);

      expect(sweepStuckJobsMock.mock.calls[0]?.[2]).toBe(balayage);
      expect(sweepStuckJobsMock.mock.calls[0]?.[3]).toMatchObject({ place: gardes });
      expect(drainFailedJobsMock.mock.calls[0]?.[2]).toBe(echecs);
    },
  );

  it.each([
    [1, 1],
    [0, 0],
  ])(
    "cible atteinte, clôture écrite sur %i ligne : %i alerte (un ajout simultané n'est pas perdu)",
    async (count, alertes) => {
      campaignFindManyMock.mockResolvedValue([
        makeCampaign({ totalTargetCount: 10, generatedCount: 10 }),
      ]);
      campaignUpdateManyMock.mockResolvedValue({ count });

      await getProcessor()(MOCK_JOB);

      expect(campaignUpdateManyMock).toHaveBeenCalledWith({
        where: { id: "campaign-1", status: "running", totalTargetCount: 10 },
        data: { status: "completed", completedAt: expect.any(Date) },
      });
      expect(campaignUpdateMock).not.toHaveBeenCalled();
      expect(alertCampaignDoneMock).toHaveBeenCalledTimes(alertes);
    },
  );

  it("par type : les reportés sont déduits de leur type", async () => {
    const antiBurst = await import("@/server/content-gen/scheduler/anti-burst");
    campaignFindManyMock.mockResolvedValue([makeCampaign()]);
    readConfigMock.mockImplementation(async (key: string) => {
      if (key === "batches") return { dailyTargetByType: { landing_ville: 5 } };
      return {};
    });
    contentGenJobGroupByMock.mockResolvedValue([
      { contentType: "landing_ville", _count: { _all: 1 } },
    ]);
    contentGenJobFindManyMock.mockResolvedValue(reportesEnAttente(2));

    await getProcessor()(MOCK_JOB);

    expect(antiBurst.computeAntiBurstSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ createdTodayByType: { landing_ville: 3 } }),
    );
  });

  it("P1: dailyArticles=96 → ceil(96/96)=1 job enqueued per tick", async () => {
    const campaign = makeCampaign({
      dailyArticles: 96,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
  });

  it("P2: dailyArticles=192 → ceil(192/96)=2 jobs enqueued per tick", async () => {
    const campaign = makeCampaign({
      dailyArticles: 192,
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["paris"],
    });
    campaignFindManyMock.mockResolvedValue([campaign]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(2);
  });

  it("P3: villeScopeMode=custom_subset avec slugs → utilise customVilleSlugs", async () => {
    const campaign = makeCampaign({
      villeScopeMode: "custom_subset",
      customVilleSlugs: ["bordeaux", "nantes"],
      anchorVilleSlugs: ["paris"],
      dailyArticles: 96,
    });
    campaignFindManyMock.mockResolvedValue([campaign]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const createArg: any = contentGenJobCreateMock.mock.calls[0]?.[0];
    expect(["bordeaux", "nantes"]).toContain(createArg?.data?.anchorVilleSlug);
    expect(cityGenerationOrderFindManyMock).not.toHaveBeenCalled();
  });

  it("P4: villeScopeMode=custom_subset vide → fallback anchorVilleSlugs", async () => {
    const campaign = makeCampaign({
      villeScopeMode: "custom_subset",
      customVilleSlugs: [],
      anchorVilleSlugs: ["lyon"],
      dailyArticles: 96,
    });
    campaignFindManyMock.mockResolvedValue([campaign]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const createArg: any = contentGenJobCreateMock.mock.calls[0]?.[0];
    expect(createArg?.data?.anchorVilleSlug).toBe("lyon");
    expect(cityGenerationOrderFindManyMock).not.toHaveBeenCalled();
  });

  it("P5: villeScopeMode=global_queue sans anchors → aucune ville (plus de top-200 automatique)", async () => {
    const campaign = makeCampaign({
      villeScopeMode: "global_queue",
      customVilleSlugs: [],
      anchorVilleSlugs: [],
      scope: "ville",
      dailyArticles: 96,
    });
    campaignFindManyMock.mockResolvedValue([campaign]);
    cityGenerationOrderFindManyMock.mockResolvedValue([
      { villeSlug: "marseille" },
      { villeSlug: "toulouse" },
    ]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(cityGenerationOrderFindManyMock).not.toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const createArg: any = contentGenJobCreateMock.mock.calls[0]?.[0];
    expect(createArg?.data?.anchorVilleSlug ?? null).toBeNull();
  });

  it("national sans ancres → aucune ville, article national", async () => {
    const campaign = makeCampaign({
      villeScopeMode: "global_queue",
      customVilleSlugs: [],
      anchorVilleSlugs: [],
      scope: "national",
      dailyArticles: 96,
    });
    campaignFindManyMock.mockResolvedValue([campaign]);
    cityGenerationOrderFindManyMock.mockResolvedValue([
      { villeSlug: "marseille" },
      { villeSlug: "toulouse" },
    ]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(cityGenerationOrderFindManyMock).not.toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const createArg: any = contentGenJobCreateMock.mock.calls[0]?.[0];
    expect(createArg?.data?.anchorVilleSlug ?? null).toBeNull();
  });
});

describe("campagne archivée", () => {
  it("l'orchestrateur ne lit que les campagnes en cours NON archivées (aucun travail payant)", async () => {
    campaignFindManyMock.mockResolvedValue([]);
    startOrchestratorWorker();
    await capturedProcessor.fn!(MOCK_JOB);
    expect(campaignFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "running", archivedAt: null } }),
    );
  });
});
