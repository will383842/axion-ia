/**
 * Délai maximal dépassé : l'exécution abandonnée ne paie plus, ne retient pas le contenu sans fin,
 * et ne libère pas la réservation du jour prise par la relance. Vrai `processJob`, fausse base.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown> & {
    status: string;
    startedAt: Date | null;
    errorMessage: string | null;
    costUsd: number | null;
  };
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    ligne: null as Ligne | null,
    ecritures: [] as Array<{
      where: Record<string, unknown>;
      data: Record<string, unknown>;
      ok: boolean;
    }>,
    appelsGenerateur: 0,
    registre: 0.5,
    surTemplate: undefined as undefined | (() => Promise<void>),
    surGenerateur: (async () => undefined) as () => Promise<unknown>,
    reporter: vi.fn(),
    liberer: vi.fn(async (_id: string) => undefined),
  };
  const memeDate = (a: unknown, b: unknown) =>
    (a instanceof Date ? a.getTime() : (a ?? null)) ===
    (b instanceof Date ? b.getTime() : (b ?? null));
  const correspond = (where: Record<string, unknown>) => {
    const l = etat.ligne;
    if (!l || where["id"] !== "job-1") return false;
    if ("startedAt" in where && !memeDate(l.startedAt, where["startedAt"])) return false;
    const st = where["status"];
    if (typeof st === "string" && l.status !== st) return false;
    if (st && typeof st === "object") {
      const o = st as { not?: string; in?: string[] };
      if (o.not !== undefined && l.status === o.not) return false;
      if (o.in && !o.in.includes(l.status)) return false;
    }
    return true;
  };
  const appliquer = (data: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && !(v instanceof Date) && "increment" in (v as object))
        continue;
      (etat.ligne as Record<string, unknown>)[k] = v;
    }
  };
  const updateMany = vi.fn(
    async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const ok = correspond(a.where);
      etat.ecritures.push({ where: a.where, data: a.data, ok });
      if (ok) appliquer(a.data);
      return { count: ok ? 1 : 0 };
    },
  );
  const prisma = {
    contentGenJob: {
      findUnique: vi.fn(async () => (etat.ligne ? { ...etat.ligne } : null)),
      update: vi.fn(async (a: { data: Record<string, unknown> }) => {
        appliquer(a.data);
        return {};
      }),
      updateMany,
    },
    reviewQueue: {
      create: vi.fn(async () => ({})),
      upsert: vi.fn(async () => ({ id: "rq-1" })),
      updateMany: vi.fn(async () => ({ count: 0 })),
      findUnique: vi.fn(async () => null),
      count: vi.fn(async () => 0),
    },
    coverageCampaign: { findUnique: vi.fn(async () => null) },
    $queryRaw: vi.fn(async () => [{ total: 0 }]),
  };
  const defauts = new Proxy(prisma as Record<string, unknown>, {
    get(cible, nom: string) {
      if (nom in cible) return cible[nom];
      return new Proxy(
        {},
        {
          get: (_t, m: string) => async () =>
            m === "count" ? 0 : m.startsWith("findMany") ? [] : null,
        },
      );
    },
  });
  const article = {
    title: "Titre de test",
    metaTitle: "Méta titre",
    metaDescription: "Méta description",
    slug: "titre-de-test",
    directAnswer: "Réponse directe. ".repeat(12),
    bodyHtml: "<h2>Un</h2><p>Corps de test.</p>",
    bodyText: "Corps de test.",
    faq: [],
    tags: [],
    indexationTier: "tier_2",
    qualityScore: 90,
    seoScore: 90,
    readabilityScore: 90,
    wordCount: 900,
    readingTimeMinutes: 4,
    totalTokens: 100,
    totalCostUsd: 0.5,
    citations: [],
  };
  const appelsAval = {
    ensureDirectAnswer: vi.fn(async () => ({ repaired: false, directAnswer: "", costUsd: 0 })),
    selectHeroImage: vi.fn(async () => null),
    sendTelegramAlert: vi.fn(),
  };
  return { etat, prisma: defauts as unknown as typeof prisma, updateMany, article, appelsAval };
});

vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: h.etat.liberer,
    depenseDuJour: async () => 0,
  }),
}));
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
    add() {
      return Promise.resolve();
    }
  }
  class UnrecoverableError extends Error {}
  class DelayedError extends Error {
    constructor() {
      super("DelayedError");
      this.name = "DelayedError";
    }
  }
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/template-resolver", () => ({
  resolveTemplateOverride: async () => {
    await h.etat.surTemplate?.();
    return null;
  },
}));
vi.mock("@/server/content-gen/lib/keyword-lock", () => ({
  acquireKeywordLock: vi.fn(async () => true),
  releaseKeywordLock: vi.fn(async () => undefined),
  KEYWORD_LOCK_TTL_SEC: 1800,
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => h.etat.registre,
}));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({
    generate: vi.fn(async () => {
      h.etat.appelsGenerateur += 1;
      await h.etat.surGenerateur();
      return { ...h.article };
    }),
  }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));
vi.mock("@/server/qualiopi/config/financing", () => ({ financementPublicCitable: () => false }));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
  alertReportsMax: vi.fn(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("./../content-quality-improver-worker", () => ({ addQualityLoopSpend: vi.fn() }));
vi.mock("@/server/content-gen/images/select-hero-image", () => ({
  selectHeroImage: h.appelsAval.selectHeroImage,
}));
vi.mock("@/server/content-gen/shared/ensure-direct-answer", () => ({
  ensureDirectAnswer: h.appelsAval.ensureDirectAnswer,
}));
vi.mock("../lib-report-borne", () => ({
  reporterBorne: (...a: unknown[]) => {
    h.etat.reporter(...a);
    return Promise.resolve();
  },
}));

import { startContentGenWorker } from "../content-gen-worker";

const ENV = { ...process.env };
const MINUTE = 60_000;
const moveToDelayed = vi.fn(async (_t: number) => undefined);

function lancer() {
  startContentGenWorker();
  return h.etat.processeur!({
    data: {
      contentGenJobId: "job-1",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload: { primaryKeyword: "ia pme" },
    },
    attemptsMade: 0,
    opts: { attempts: 3 },
    updateData: vi.fn(),
    moveToDelayed,
  });
}
/** Exécutions suspendues dans le générateur, à terminer à la main. */
let finir: Array<() => void> = [];
const suivre = (p: Promise<unknown>) => {
  const etat = { fini: false };
  void p.catch(() => undefined).finally(() => (etat.fini = true));
  return etat;
};
async function demarrer(n: number) {
  const p = lancer();
  const etat = suivre(p);
  await vi.waitFor(() => expect(h.etat.appelsGenerateur).toBe(n), { timeout: 30_000 });
  return etat;
}
/** Comme `requeueContentGenJob` : même ligne, jeton remis à `null`. */
const relancer = () =>
  Object.assign(h.etat.ligne!, { status: "queued", startedAt: null, errorMessage: null });
const depasserLeDelai = async () => {
  await vi.advanceTimersByTimeAsync(MINUTE + 1000);
  expect(h.etat.ligne!.status).toBe("failed");
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  finir = [];
  h.etat.ecritures.length = 0;
  h.etat.appelsGenerateur = 0;
  h.etat.surGenerateur = () =>
    new Promise((_ok, ko) => finir.push(() => ko(new Error("fin tardive"))));
  h.etat.ligne = {
    id: "job-1",
    status: "queued",
    startedAt: null,
    errorMessage: null,
    costUsd: null,
    campaignId: null,
    templateId: null,
    idempotencyKey: "cle-test",
    createdBy: "test",
    inputPayload: { primaryKeyword: "ia pme" },
    outputJsonRaw: null,
    anchorVilleSlug: null,
    anchorDepartementCode: null,
    anchorRegionSlug: null,
    targetAudienceSize: null,
    targetAudienceOrganisation: null,
    correlationId: null,
    qualityImprovementAttempts: 0,
  };
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
  process.env["CONTENT_GEN_JOB_TIMEOUT_MS"] = String(MINUTE);
  delete process.env["CONTENT_EQUIPE_EDITORIALE"];
  vi.useFakeTimers();
});
afterEach(async () => {
  for (const f of finir) f();
  await vi.advanceTimersByTimeAsync(30 * MINUTE);
  vi.useRealTimers();
  vi.restoreAllMocks();
  process.env = { ...ENV };
});

describe("worker : délai maximal dépassé", { timeout: 60_000 }, () => {
  it("(ii) exécution qui ne finit jamais : relance repoussée avant 15 min, acceptée après", async () => {
    await demarrer(1);
    await depasserLeDelai();
    relancer();
    await vi.advanceTimersByTimeAsync(14 * MINUTE - 2000);
    await expect(lancer()).rejects.toThrow("DelayedError");
    expect(h.etat.appelsGenerateur).toBe(1);
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    await demarrer(2);
  });

  it("(iii) la fin tardive de l'ancienne ne rend pas la marque de la relance", async () => {
    // La relance a un délai plus long : elle tourne encore quand l'ancienne finit.
    const a = await demarrer(1);
    await depasserLeDelai();
    await vi.advanceTimersByTimeAsync(15 * MINUTE);
    relancer();
    process.env["CONTENT_GEN_JOB_TIMEOUT_MS"] = String(60 * MINUTE);
    await demarrer(2);
    finir[0]!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(a.fini).toBe(true);
    await expect(lancer()).rejects.toThrow("DelayedError");
    expect(h.etat.appelsGenerateur).toBe(2);
  });

  it("(iv) la fin tardive de l'ancienne ne libère pas la réservation du jour de la relance", async () => {
    await demarrer(1);
    await depasserLeDelai();
    await vi.advanceTimersByTimeAsync(15 * MINUTE);
    relancer();
    process.env["CONTENT_GEN_JOB_TIMEOUT_MS"] = String(60 * MINUTE);
    await demarrer(2);
    finir[0]!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.etat.liberer).not.toHaveBeenCalled();
    finir[1]!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.etat.liberer).toHaveBeenCalledTimes(1);
  });

  it("(iv bis) sans relance, la fin tardive libère bien sa réservation", async () => {
    await demarrer(1);
    await depasserLeDelai();
    finir[0]!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.etat.liberer).toHaveBeenCalledTimes(1);
  });

  it("(iv ter) relance en file mais pas commencée : l'ancienne rend sa réservation", async () => {
    await demarrer(1);
    await depasserLeDelai();
    relancer();
    finir[0]!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.etat.liberer).toHaveBeenCalledTimes(1);
  });

  it("(iv quater) idem une fois la marque rendue au bout de 15 min", async () => {
    await demarrer(1);
    await depasserLeDelai();
    await vi.advanceTimersByTimeAsync(16 * MINUTE);
    relancer();
    finir[0]!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.etat.liberer).toHaveBeenCalledTimes(1);
  });

  it("(v) exécution normale : réservation libérée et contenu reprenable aussitôt", async () => {
    h.etat.surGenerateur = async () => undefined;
    await lancer();
    expect(h.etat.liberer).toHaveBeenCalledTimes(1);
    relancer();
    await lancer();
    expect(h.etat.appelsGenerateur).toBe(2);
    expect(moveToDelayed).not.toHaveBeenCalled();
  });
});
