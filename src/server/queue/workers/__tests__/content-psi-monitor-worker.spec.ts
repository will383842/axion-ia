/**
 * Sub-agent D Sprint S+5 P2-10 (2026-05-20) — Tests Vitest content-psi-monitor-worker.
 *
 * Worker BullMQ cron weekly (lundi 03:00 UTC). Query PageSpeed Insights API
 * sur 15 URLs stratégiques mobile, persist samples (navigationType=psi-lab),
 * compare avec p75 RUM 7j, alert si Δ > 50%.
 *
 * Le worker expose déjà `runPsiTickForTest` + `_internals` (PSI_TICK + parsePsi).
 * On l'utilise directement (pas besoin de mocker bullmq.Worker).
 *
 * Couvre :
 *  1. happy path : 15 URLs scannées, samples persistés, divergences = 0
 *  2. failure path : GOOGLE_PSI_API_KEY absent → skip silencieux + 0 fetch
 *  3. edge case : Core Web Vitals seuil dépassé (LCP > 2500ms vs RUM 1500ms)
 *     → alertWebVitalsBulk déclenchée avec top 5
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const {
  webVitalCreateMock,
  webVitalFindManyMock,
  alertBulkMock,
  readKillSwitchMock,
  configUpsertMock,
} = vi.hoisted(() => ({
  configUpsertMock: vi.fn().mockResolvedValue({}),
  webVitalCreateMock: vi.fn().mockResolvedValue({}),
  webVitalFindManyMock: vi.fn().mockResolvedValue([]),
  alertBulkMock: vi.fn().mockResolvedValue(undefined),
  readKillSwitchMock: vi.fn().mockResolvedValue({ active: false }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: { upsert: configUpsertMock },
    webVitalSample: {
      create: webVitalCreateMock,
      findMany: webVitalFindManyMock,
    },
  },
}));

// Défaut 537 : l'avance d'un travail coupé, gardée dans Redis.
const avance = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/redis", () => ({
  redis: {
    hget: async (c: string, f: string) => avance.get(`${c}|${f}`) ?? null,
    hset: async (c: string, f: string, v: string) => avance.set(`${c}|${f}`, v),
    expire: async () => 1,
  },
}));

vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertWebVitalsBulk: alertBulkMock,
}));

// Fix 2026-08-15 (F8) : le worker consulte désormais le kill switch global
// avant de consommer le quota PSI — mocké inactif par défaut.
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: readKillSwitchMock,
}));

import { runPsiTickForTest, _internals } from "../content-psi-monitor-worker";

const ORIG_PSI_KEY = process.env.GOOGLE_PSI_API_KEY;

// Helper : construit une réponse PSI minimale
function makePsiResponse(opts: {
  lcp?: number;
  cls?: number;
  tbt?: number;
  fieldLcp?: number;
  fieldInp?: number;
}) {
  return {
    lighthouseResult: {
      audits: {
        "largest-contentful-paint": opts.lcp !== undefined ? { numericValue: opts.lcp } : undefined,
        "cumulative-layout-shift": opts.cls !== undefined ? { numericValue: opts.cls } : undefined,
        "total-blocking-time": opts.tbt !== undefined ? { numericValue: opts.tbt } : undefined,
      },
    },
    loadingExperience: {
      metrics: {
        ...(opts.fieldLcp !== undefined && {
          LARGEST_CONTENTFUL_PAINT_MS: { percentile: opts.fieldLcp },
        }),
        ...(opts.fieldInp !== undefined && {
          INTERACTION_TO_NEXT_PAINT: { percentile: opts.fieldInp },
        }),
      },
    },
  };
}

describe("content-psi-monitor-worker — Sub-agent D Sprint S+5 P2-10", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    webVitalCreateMock.mockResolvedValue({});
    webVitalFindManyMock.mockResolvedValue([]);
    alertBulkMock.mockResolvedValue(undefined);
    readKillSwitchMock.mockResolvedValue({ active: false });
    // Bypass throttle 2s entre URLs : stub setTimeout pour qu'il résolve
    // immédiatement (worker throttle 15 × 2s = 30s sinon, hors budget tests).
    // AbortController.setTimeout du fetch est aussi affecté mais OK car on
    // mock fetch en amont (pas de réseau réel).
    const originalSetTimeout = global.setTimeout;
    vi.stubGlobal("setTimeout", ((fn: () => void) => {
      // Détecte le polyfill Node : si appelé avec un cb seul, exécute tout de suite
      if (typeof fn === "function") {
        queueMicrotask(fn);
        return 0 as unknown as ReturnType<typeof setTimeout>;
      }
      return originalSetTimeout(fn as never, 0);
    }) as typeof setTimeout);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (ORIG_PSI_KEY === undefined) {
      delete process.env.GOOGLE_PSI_API_KEY;
    } else {
      process.env.GOOGLE_PSI_API_KEY = ORIG_PSI_KEY;
    }
  });

  it("failure path : GOOGLE_PSI_API_KEY absent → skip silencieux + 0 fetch + 0 sample", async () => {
    delete process.env.GOOGLE_PSI_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    await runPsiTickForTest();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(webVitalCreateMock).not.toHaveBeenCalled();
    expect(alertBulkMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("GOOGLE_PSI_API_KEY absent"));
    warnSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("F8 2026-08-15 : kill switch actif → skip propre, 0 fetch PSI (quota préservé)", async () => {
    process.env.GOOGLE_PSI_API_KEY = "test-psi-key";
    readKillSwitchMock.mockResolvedValue({ active: true, reason: "arrêt d'urgence test" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    // Ne doit PAS throw : skip silencieux, pas d'échec bruyant.
    await expect(runPsiTickForTest()).resolves.not.toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(webVitalCreateMock).not.toHaveBeenCalled();
    expect(alertBulkMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("kill switch actif"));
    warnSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("happy path : 15 URLs scannées + samples persistés (LCP < seuil RUM) → 0 alerte", async () => {
    process.env.GOOGLE_PSI_API_KEY = "test-psi-key";

    // Réponse PSI standard : LCP 1500ms (< budget 1800), CLS 0.02 (good)
    const psiResp = makePsiResponse({ lcp: 1500, cls: 0.02, tbt: 100 });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => psiResp,
    });
    vi.stubGlobal("fetch", fetchMock);

    // RUM p75 = 1400 → diff = (1500-1400)/1400 = 7% < 50% → pas de divergence
    webVitalFindManyMock.mockResolvedValue(
      Array.from({ length: 10 }, () => ({
        url: "/fr",
        metric: "LCP",
        value: 1400,
      })),
    );

    await runPsiTickForTest();

    // 15 URLs ciblées
    expect(_internals.TARGET_URLS).toHaveLength(15);
    expect(fetchMock).toHaveBeenCalledTimes(15);
    // 3 metrics persistées par URL (LCP, CLS, TBT) × 15 URLs = 45 samples
    expect(webVitalCreateMock).toHaveBeenCalledTimes(45);
    // Aucune divergence > 50% → pas d'alerte
    expect(alertBulkMock).not.toHaveBeenCalled();
  });

  it("edge case : LCP PSI 3500ms vs RUM 1500ms (Δ 133%) → alertWebVitalsBulk déclenchée", async () => {
    process.env.GOOGLE_PSI_API_KEY = "test-psi-key";

    // LCP PSI critique : 3500ms (> Google good 2500)
    const psiResp = makePsiResponse({ lcp: 3500, cls: 0.15 });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => psiResp,
    });
    vi.stubGlobal("fetch", fetchMock);

    // RUM p75 = 1500ms pour /fr/audit (4 verticales doctrine) sur toutes les URLs
    // Need ≥ 5 samples par groupe (MIN_SAMPLES)
    const rumSamples = _internals.TARGET_URLS.flatMap((url) => {
      const path = new URL(url).pathname;
      return Array.from({ length: 6 }, () => ({
        url: path,
        metric: "LCP",
        value: 1500,
      }));
    });
    webVitalFindManyMock.mockResolvedValue(rumSamples);

    await runPsiTickForTest();

    // Divergence détectée → alertWebVitalsBulk appelée (top 5)
    expect(alertBulkMock).toHaveBeenCalledTimes(1);
    const [topFive, totalCount, windowHours] = alertBulkMock.mock.calls[0] as [
      ReadonlyArray<{ url: string; metric: string; p75: number; budget: number }>,
      number,
      number,
    ];
    expect(topFive.length).toBeLessThanOrEqual(5);
    expect(topFive.length).toBeGreaterThan(0);
    // Metric label PSI-DIVERGE
    expect(topFive[0]?.metric).toContain("PSI-DIVERGE");
    expect(topFive[0]?.p75).toBe(3500);
    expect(topFive[0]?.budget).toBe(1500); // RUM porté dans `budget`
    // totalCount ≥ topFive.length (15 URLs × 1 metric LCP = 15 divergences)
    expect(totalCount).toBeGreaterThanOrEqual(topFive.length);
    expect(windowHours).toBe(168); // 7j
  });

  it("relevé bureau : éteint par défaut (15 appels, tous mobiles)", async () => {
    process.env.GOOGLE_PSI_API_KEY = "test-psi-key";
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => makePsiResponse({ lcp: 1500 }) });
    vi.stubGlobal("fetch", fetchMock);

    await runPsiTickForTest();

    expect(fetchMock).toHaveBeenCalledTimes(15);
    expect(configUpsertMock).not.toHaveBeenCalled();
  });

  it("relevé bureau allumé : instantané à part, jamais mêlé aux mesures de terrain", async () => {
    process.env.GOOGLE_PSI_API_KEY = "test-psi-key";
    vi.stubEnv("PSI_BUREAU_ENABLED", "true");
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => makePsiResponse({ lcp: 1500 }) });
    vi.stubGlobal("fetch", fetchMock);

    await runPsiTickForTest();

    expect(fetchMock).toHaveBeenCalledTimes(30);
    expect(String(fetchMock.mock.calls[29]?.[0])).toContain("strategy=DESKTOP");
    expect(webVitalCreateMock).toHaveBeenCalledTimes(15);
    const ecrit = configUpsertMock.mock.calls[0]?.[0] as {
      create: { key: string; value: { mesures: unknown[] } };
    };
    expect(ecrit.create.key).toBe("seo:psi-bureau");
    expect(ecrit.create.value.mesures).toHaveLength(15);
    vi.unstubAllEnvs();
  });

  it("défaut 537 : coupé à la 9e page puis repris, il ne mesure que le reste, sans doublon", async () => {
    process.env.GOOGLE_PSI_API_KEY = "test-psi-key";
    vi.stubEnv("PSI_BUREAU_ENABLED", "true");
    avance.clear();
    const mesurees: string[] = [];
    let mourirA = 9;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        // Processus tué : la promesse ne revient jamais.
        if (mesurees.length + 1 === mourirA) await new Promise(() => {});
        mesurees.push(u);
        return { ok: true, json: async () => makePsiResponse({ lcp: 1500 }) };
      }),
    );
    const vider = async () => {
      for (let i = 0; i < 2_000; i++) await Promise.resolve();
      await vi.dynamicImportSettled();
      for (let i = 0; i < 2_000; i++) await Promise.resolve();
    };

    void runPsiTickForTest("repeat:lundi");
    await vi.waitUntil(async () => (await vider(), mesurees.length === 8));
    expect(webVitalCreateMock).not.toHaveBeenCalled();

    // Repris, puis coupé de nouveau pendant le relevé « bureau ».
    mourirA = 20;
    void runPsiTickForTest("repeat:lundi");
    await vi.waitUntil(async () => (await vider(), mesurees.length === 19));
    expect(webVitalCreateMock).toHaveBeenCalledTimes(15);

    mourirA = 0;
    await runPsiTickForTest("repeat:lundi");
    expect(mesurees).toHaveLength(30);
    expect(new Set(mesurees).size).toBe(30);
    expect(webVitalCreateMock).toHaveBeenCalledTimes(15);
    expect(configUpsertMock).toHaveBeenCalledTimes(1);

    // La semaine suivante porte un autre numéro : tout est mesuré de nouveau.
    await runPsiTickForTest("repeat:lundi-suivant");
    expect(mesurees).toHaveLength(60);
    vi.unstubAllEnvs();
  });
});
