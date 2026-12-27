/**
 * C44 (lot B) : dès que la chaîne rend un article à relire, son texte est en base. Une étape suivante
 * qui échoue laisse un job `needs_review`, avec sa fiche `pending` et le motif, jamais `failed` sans
 * texte. Vrai `processJob`, fausse base (même harnais que `annulation-job-worker.spec.ts`).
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
    politiques: undefined as undefined | Record<string, unknown>,
    delaiDepasse: false,
    pannePersisted: false,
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
      updateMany: vi.fn(async (_a: unknown) => ({ count: 0 })),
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
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
const chaine = vi.hoisted(() => ({ produire: vi.fn(), reprendre: vi.fn(async () => true) }));
vi.mock("@/server/content-gen/chaine/branchement/selection", () => ({
  chaineDoitTraiter: () => true,
}));
vi.mock("@/server/content-gen/chaine/branchement/execution-io", () => ({
  chaineTraiteCeJob: async () => true,
  sujetDepuisCharge: () => ({ n: 1, secteurSlug: null }),
  produireParChaine: chaine.produire,
  reprendreEnAvalChaine: chaine.reprendre,
  terminerJobChaine: vi.fn(async () => true),
  prochainMatinParis: () => new Date(),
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
  logStep: vi.fn(async (_id: string, _e: string, m: string) => {
    if (h.etat.pannePersisted && m.startsWith("Job persisted")) throw new Error("journal en panne");
  }),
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
  readContentGenConfig: async (k: string, def: unknown) =>
    k === "policies" && h.etat.politiques ? h.etat.politiques : def,
}));
vi.mock("@/server/content-gen/quality/search-intent-validator", async (importOriginal) => {
  const o =
    await importOriginal<typeof import("@/server/content-gen/quality/search-intent-validator")>();
  return {
    ...o,
    validateIntentAlignment: (a: Parameters<typeof o.validateIntentAlignment>[0]) => ({
      ...o.validateIntentAlignment(a),
      aligned: true,
    }),
  };
});
vi.mock("../../lib/delai-job", async (importOriginal) => {
  const o = await importOriginal<typeof import("../../lib/delai-job")>();
  return {
    ...o,
    messageDelaiDepasse: (id: string) =>
      h.etat.delaiDepasse ? "délai dépassé" : o.messageDelaiDepasse(id),
  };
});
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

import { enregistrerEchecStalled, startContentGenWorker } from "../content-gen-worker";

const ENV = { ...process.env };

function lancer() {
  startContentGenWorker();
  const proc = h.etat.processeur;
  if (!proc) throw new Error("processeur non capturé");
  return proc({
    data: {
      contentGenJobId: "job-1",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload: { primaryKeyword: "ia pme" },
    },
    attemptsMade: 0,
    opts: { attempts: 3 },
    updateData: vi.fn(),
    moveToDelayed: vi.fn(),
  });
}

const ecritures = () => h.etat.ecritures.filter((e) => e.ok).map((e) => e.data);
const statutsEcrits = () =>
  ecritures()
    .map((d) => d["status"])
    .filter(Boolean);

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.ecritures.length = 0;
  h.etat.appelsGenerateur = 0;
  h.etat.registre = 0.5;
  h.etat.surTemplate = undefined;
  h.etat.surGenerateur = async () => undefined;
  h.etat.politiques = undefined;
  h.etat.delaiDepasse = false;
  h.etat.pannePersisted = false;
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
  delete process.env["CONTENT_EQUIPE_EDITORIALE"];
});
afterEach(() => {
  process.env = { ...ENV };
});

const SORTIE = () => ({
  ...h.article,
  chaine: { version: 1, issue: "a_relire" as const, relectureObligatoire: true as const },
});
const texteEnBase = () => h.etat.ligne!["outputJsonRaw"] as Record<string, unknown> | null;
const fiche = () => vi.mocked(h.prisma.reviewQueue.create);

beforeEach(() => {
  chaine.produire.mockReset();
  chaine.produire.mockImplementation(async () => ({ issue: "a_relire", sortie: SORTIE() }));
  h.appelsAval.selectHeroImage.mockReset();
  h.appelsAval.selectHeroImage.mockResolvedValue(null);
});

describe("article de la chaîne : jamais perdu après la rédaction", () => {
  it("le texte complet est en base AVANT l'étape suivante", async () => {
    let vu: unknown = null;
    h.appelsAval.selectHeroImage.mockImplementationOnce(async () => {
      vu = structuredClone(texteEnBase());
      return null;
    });
    await lancer();
    expect(vu).toMatchObject({ bodyHtml: h.article.bodyHtml, chaine: { issue: "a_relire" } });
  });

  it("exception après la chaîne : needs_review, texte gardé, une fiche pending avec le motif", async () => {
    h.appelsAval.selectHeroImage.mockRejectedValueOnce(new Error("photothèque en panne"));
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.etat.ligne!.status).toBe("needs_review");
    expect(h.etat.ligne!.errorMessage).toContain("photothèque en panne");
    expect(texteEnBase()).toMatchObject({ title: "Titre de test", bodyHtml: h.article.bodyHtml });
    expect(statutsEcrits()).not.toContain("failed");
    expect(fiche()).toHaveBeenCalledTimes(1);
    expect(fiche()).toHaveBeenCalledWith({
      data: {
        jobId: "job-1",
        status: "pending",
        reviewNotes: expect.stringContaining("photothèque en panne"),
      },
    });
  });

  it("annulé pendant l'étape suivante : le job reste annulé, aucune fiche", async () => {
    h.appelsAval.selectHeroImage.mockImplementationOnce(async () => {
      h.etat.ligne!.status = "cancelled";
      throw new Error("photothèque en panne");
    });
    await lancer();
    expect(h.etat.ligne!.status).toBe("cancelled");
    expect(fiche()).not.toHaveBeenCalled();
  });

  it("relancé pendant l'étape suivante : l'ancienne exécution n'écrase rien", async () => {
    h.appelsAval.selectHeroImage.mockImplementationOnce(async () => {
      Object.assign(h.etat.ligne!, { status: "queued", startedAt: null });
      throw new Error("photothèque en panne");
    });
    await lancer();
    expect(h.etat.ligne!.status).toBe("queued");
    expect(fiche()).not.toHaveBeenCalled();
  });

  it("sans panne : un article marqué finit needs_review, jamais approuvé", async () => {
    await lancer();
    expect(h.etat.ligne!.status).toBe("needs_review");
    expect(statutsEcrits()).not.toContain("approved");
    expect(statutsEcrits()).not.toContain("quality_improving");
  });
});

describe("article de la chaîne : approbations, coût et sortie finale", () => {
  const reprises = () => vi.mocked(h.prisma.reviewQueue.updateMany).mock.calls.map((c) => c[0]);

  it("une approbation antérieure à l'exécution repasse en attente, même signée", async () => {
    h.appelsAval.selectHeroImage.mockRejectedValueOnce(new Error("panne"));
    await lancer();
    const jeton = h.etat.ligne!.startedAt;
    expect(jeton).toBeInstanceOf(Date);
    expect(reprises()).toContainEqual(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            { status: { in: ["approved", "promoted_t1"] }, reviewedAt: { lt: jeton } },
          ]),
        }),
      }),
    );
  });

  it("délai dépassé : le coût payé est inscrit comme sur le chemin normal", async () => {
    h.appelsAval.selectHeroImage.mockImplementationOnce(async () => {
      h.etat.delaiDepasse = true;
      throw new Error("délai");
    });
    await lancer().catch(() => undefined);
    expect(ecritures().find((d) => d["status"] === "needs_review")).toMatchObject({
      costUsd: 0.5,
    });
  });

  it("le comptage de l'alerte échoue : le résultat final n'est pas touché", async () => {
    vi.mocked(h.prisma.reviewQueue.count).mockRejectedValueOnce(new Error("base"));
    await lancer();
    expect(h.etat.ligne!.status).toBe("needs_review");
    expect(h.etat.ligne!.errorMessage ?? "").not.toContain("chaine_aval_echec");
  });

  it("panne après l'écriture finale : la sortie finale n'est jamais remplacée par le brouillon", async () => {
    const normal = h.updateMany.getMockImplementation()!;
    let refuse = false;
    h.updateMany.mockImplementation(async (a) => {
      if (!refuse && a.data["outputJsonRaw"]) {
        refuse = true;
        return { count: 0 };
      }
      return normal(a);
    });
    h.etat.pannePersisted = true;
    await lancer();
    h.updateMany.mockImplementation(normal);
    const garde = ecritures().find((d) => String(d["errorMessage"]).startsWith("chaine_aval"));
    expect(garde).toBeDefined();
    expect(garde).not.toHaveProperty("outputJsonRaw");
  });

  it("tâche calée puis relancée entre-temps : la relance n'est pas reprise", async () => {
    Object.assign(h.etat.ligne!, {
      status: "running",
      startedAt: new Date(),
      outputJsonRaw: SORTIE(),
    });
    const { logStepError } = await import("@/server/content-gen/shared/generation-log");
    vi.mocked(logStepError).mockImplementationOnce(async () => {
      Object.assign(h.etat.ligne!, { status: "queued", startedAt: null });
    });
    await enregistrerEchecStalled(
      { data: { contentGenJobId: "job-1" } },
      new Error("job stalled more than allowable limit"),
    );
    expect(h.etat.ligne!.status).toBe("queued");
  });
});

describe("garde de la marque : réglages automatiques ouverts", () => {
  const OUVERTS = {
    publicationSansRelectureAutorisee: true,
    factoryAutoPublishAllBlogTypes: true,
  };

  it("article marqué : needs_review, jamais approuvé", async () => {
    h.etat.politiques = OUVERTS;
    await lancer();
    expect(h.etat.ligne!.status).toBe("needs_review");
    expect(statutsEcrits()).not.toContain("approved");
  });

  it("témoin sans la marque : les mêmes réglages approuvent", async () => {
    h.etat.politiques = OUVERTS;
    chaine.produire.mockImplementation(async () => ({
      issue: "a_relire",
      sortie: {
        ...SORTIE(),
        chaine: { version: 1, issue: "a_relire", relectureObligatoire: false },
      },
    }));
    await lancer();
    expect(statutsEcrits()).toContain("approved");
  });
});
