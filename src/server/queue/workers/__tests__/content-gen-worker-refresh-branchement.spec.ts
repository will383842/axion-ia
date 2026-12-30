// @vitest-environment node
/**
 * F130 — branchement RÉEL du refresh dans le worker de génération (Prisma simulé, `processJob`
 * réel) : hors refresh les contrôles sont inchangés ; en refresh, `checkDedup` n'est pas appelé et
 * les trois corpus (plagiat, plan, sujet) excluent uniquement l'article remplacé ; un refresh sur
 * un article d'origine inconnue, déposé à la main ou déjà en file est refusé AVANT tout appel payant.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    ligne: null as null | Record<string, unknown>,
    appelsGenerateur: 0,
    articleSource: { generatedByJobId: "src-job" } as null | { generatedByJobId: string | null },
    jobSource: { createdBy: "u1" } as null | { createdBy: string },
    autreRefresh: null as null | { id: string },
  };
  const articleFindMany = vi.fn(async (_a: unknown) => [] as unknown[]);
  const checkDedup = vi.fn(async (_a: unknown) => ({ passed: true, duplicates: [] }));
  const updateMany = vi.fn(async (a: { data: Record<string, unknown> }) => {
    if (etat.ligne) Object.assign(etat.ligne, a.data);
    return { count: 1 };
  });
  const prisma = {
    contentGenJob: {
      findUnique: vi.fn(async (a: { where: { id: string } }) =>
        a.where.id === "job-1"
          ? etat.ligne
            ? { ...etat.ligne }
            : null
          : etat.jobSource
            ? { ...etat.jobSource }
            : null,
      ),
      findFirst: vi.fn(async () => etat.autreRefresh),
      findMany: vi.fn(async () => []),
      update: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (etat.ligne) Object.assign(etat.ligne, a.data);
        return {};
      }),
      updateMany,
    },
    article: {
      findMany: articleFindMany,
      findUnique: vi.fn(async () => (etat.articleSource ? { ...etat.articleSource } : null)),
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
  const proxy = new Proxy(prisma as Record<string, unknown>, {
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
    bodyHtml: "<h2>Un</h2><p>Corps de test.</p><h2>Deux</h2><p>Suite.</p><h3>Trois</h3><p>Fin.</p>",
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
  return { etat, prisma: proxy as unknown as typeof prisma, articleFindMany, checkDedup, article };
});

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
  class DelayedError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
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
  resolveTemplateOverride: async () => null,
}));
vi.mock("@/server/content-gen/lib/keyword-lock", () => ({
  acquireKeywordLock: vi.fn(async () => true),
  releaseKeywordLock: vi.fn(async () => undefined),
  KEYWORD_LOCK_TTL_SEC: 1800,
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => 0.5,
}));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({
    generate: vi.fn(async () => {
      h.etat.appelsGenerateur += 1;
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
  selectHeroImage: vi.fn(async () => null),
}));
vi.mock("@/server/content-gen/shared/ensure-direct-answer", () => ({
  ensureDirectAnswer: vi.fn(async () => ({ repaired: false, directAnswer: "", costUsd: 0 })),
}));
vi.mock("../lib-report-borne", () => ({ reporterBorne: vi.fn(async () => undefined) }));
vi.mock("@/server/content-gen/quality/dedup-guard", async (orig) => {
  const reel = await orig<typeof import("@/server/content-gen/quality/dedup-guard")>();
  return { ...reel, checkDedup: h.checkDedup };
});

import { startContentGenWorker } from "../content-gen-worker";

function lancer(inputPayload: Record<string, unknown>) {
  startContentGenWorker();
  const proc = h.etat.processeur;
  if (!proc) throw new Error("processeur non capturé");
  return proc({
    data: {
      contentGenJobId: "job-1",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload,
    },
    attemptsMade: 0,
    opts: { attempts: 3 },
    updateData: vi.fn(),
    moveToDelayed: vi.fn(),
  });
}

const ligne = (inputPayload: Record<string, unknown>) => ({
  id: "job-1",
  status: "queued",
  startedAt: null,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  errorMessage: null,
  costUsd: null,
  campaignId: null,
  templateId: null,
  idempotencyKey: "cle-test",
  createdBy: "test",
  inputPayload,
  outputJsonRaw: null,
  anchorVilleSlug: null,
  anchorDepartementCode: null,
  anchorRegionSlug: null,
  targetAudienceSize: null,
  targetAudienceOrganisation: null,
  correlationId: null,
  qualityImprovementAttempts: 0,
});

/** Les `where` des findMany d'articles qui ont une clause NOT (plagiat, plan, sujet). */
const wheresAvecNot = () =>
  h.articleFindMany.mock.calls
    .map((c) => (c[0] as { where?: Record<string, unknown> }).where ?? {})
    .filter((w) => "NOT" in w);

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.appelsGenerateur = 0;
  h.etat.articleSource = { generatedByJobId: "src-job" };
  h.etat.jobSource = { createdBy: "u1" };
  h.etat.autreRefresh = null;
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
  process.env["VOYAGE_AI_FINGERPRINT_FALLBACK"] = "true";
  delete process.env["CONTENT_EQUIPE_EDITORIALE"];
});

describe("worker de génération — branchement du refresh (F130)", () => {
  it("refresh : checkDedup non appelé, les trois corpus excluent seulement l'article remplacé", async () => {
    const payload = { primaryKeyword: "ia pme", title: "Titre de test", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    await lancer(payload);
    expect(h.etat.appelsGenerateur).toBe(1);
    expect(h.checkDedup).not.toHaveBeenCalled();
    const w = wheresAvecNot();
    // plagiat + plan + sujet = trois corpus
    expect(w.length).toBeGreaterThanOrEqual(3);
    const exclusionsRefresh = w.filter(
      (x) =>
        JSON.stringify(x["NOT"]).includes('"id":"art-1"') &&
        !JSON.stringify(x["NOT"]).includes("src-job"),
    );
    expect(exclusionsRefresh.length).toBeGreaterThanOrEqual(3);
  });

  it("hors refresh : checkDedup appelé, where des corpus inchangé (aucune exclusion d'article)", async () => {
    const payload = { primaryKeyword: "ia pme", title: "Titre de test" };
    h.etat.ligne = ligne(payload);
    await lancer(payload);
    expect(h.checkDedup).toHaveBeenCalledTimes(1);
    for (const x of wheresAvecNot()) {
      expect(JSON.stringify(x["NOT"])).not.toContain('"id"');
    }
    // plagiat et plan : aucune clause NOT hors refresh ; le sujet garde son NOT historique.
    const sansNot = h.articleFindMany.mock.calls.filter(
      (c) => !("NOT" in ((c[0] as { where?: object }).where ?? {})),
    );
    expect(sansNot.length).toBeGreaterThanOrEqual(2);
  });

  it.each([
    ["déjà écrit une fois", 1, new Date("2026-12-01T10:00:00Z")],
    ["jamais écrit", 0, undefined],
  ])("contrôle de doublon d'un article %s", async (_cas, essais, depuis) => {
    const payload = { title: "Titre de test" };
    h.etat.ligne = { ...ligne(payload), qualityImprovementAttempts: essais };
    await lancer(payload);
    const entree = h.checkDedup.mock.calls[0]?.[0] as { reecritDepuis?: Date };
    expect(entree.reecritDepuis).toEqual(depuis);
  });

  it("refresh d'un article d'origine inconnue (generatedByJobId nul) : refusé avant tout appel payant", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    h.etat.articleSource = { generatedByJobId: null };
    await expect(lancer(payload)).rejects.toThrow(/origine_inconnue/);
    expect(h.etat.appelsGenerateur).toBe(0);
    expect(h.etat.ligne!["status"]).toBe("failed");
  });

  it("refresh refusé : la fiche est rendue à la file « À valider »", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    h.etat.articleSource = null;
    await expect(lancer(payload)).rejects.toThrow(/article_introuvable/);
    expect(h.prisma.reviewQueue.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "pending" }) }),
    );
  });

  it("refresh refusé mais job relancé entre-temps : rien n'est écrit ni rendu", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    h.etat.articleSource = null;
    h.prisma.contentGenJob.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
    await lancer(payload);
    expect(h.prisma.contentGenJob.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: "job-1", startedAt: null }),
      }),
    );
    expect(h.prisma.reviewQueue.updateMany).not.toHaveBeenCalled();
    expect(h.etat.appelsGenerateur).toBe(0);
  });

  it("refresh d'un article dont le job source est purgé : refusé", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    h.etat.jobSource = null;
    await expect(lancer(payload)).rejects.toThrow(/job_source_introuvable/);
    expect(h.etat.appelsGenerateur).toBe(0);
  });

  it("refresh d'un article déposé à la main : refusé", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    h.etat.jobSource = { createdBy: "depot-manuel" };
    await expect(lancer(payload)).rejects.toThrow(/depot_manuel/);
    expect(h.etat.appelsGenerateur).toBe(0);
  });

  it("refresh déjà en file pour le même article : refusé par le worker", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    h.etat.autreRefresh = { id: "job-0" };
    await expect(lancer(payload)).rejects.toThrow(/refresh_deja_en_file/);
    expect(h.etat.appelsGenerateur).toBe(0);
    expect(h.etat.ligne!["status"]).toBe("failed");
  });

  it("refresh d'un article IA normal : accepté", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    await lancer(payload);
    expect(h.etat.appelsGenerateur).toBe(1);
  });

  it("job déjà published : la garde de refresh ne le repasse jamais en failed", async () => {
    const payload = { primaryKeyword: "ia pme", title: "T", refreshArticleId: "art-1" };
    h.etat.ligne = { ...ligne(payload), status: "published" };
    h.etat.articleSource = { generatedByJobId: null };
    await lancer(payload);
    expect(h.etat.appelsGenerateur).toBe(0);
    expect(h.etat.ligne!["status"]).toBe("published");
  });

  it("corpus « sujet » : les articles sans job d'origine (NULL) restent comparés", async () => {
    const payload = { primaryKeyword: "ia pme", title: "Titre de test", refreshArticleId: "art-1" };
    h.etat.ligne = ligne(payload);
    await lancer(payload);
    const sujet = wheresAvecNot().find((w) => JSON.stringify(w).includes('"generatedByJobId"'));
    expect(sujet).toBeDefined();
    expect(sujet!["AND"]).toEqual([
      { OR: [{ generatedByJobId: null }, { generatedByJobId: { not: "job-1" } }] },
    ]);
    expect(sujet!["NOT"]).toEqual([{ id: "art-1" }]);
  });
});
