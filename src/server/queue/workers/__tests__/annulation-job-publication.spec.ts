/**
 * Publication d'un job annulé : pas d'article, fiche `pending` ; annulation pendant la transaction :
 * rien de publié (tests 10 et 11). Même harnais que l'indexation automatique (#3623). Données de test.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const {
  reviewFindMock,
  readConfigMock,
  workerCtorMock,
  capturedProcessor,
  articleCreateMock,
  traductionCreateMock,
  cgUpdateMock,
  enqueueIndexingMock,
  txJobUpdateMany,
  ficheUpdateMany,
  cgUpdateManyMock,
  planAllumeMock,
  intentionLire,
  intentionMaj,
} = vi.hoisted(() => {
  const captured: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };
  return {
    reviewFindMock: vi.fn(),
    readConfigMock: vi.fn(),
    workerCtorMock: vi.fn((_name: string, fn: (job: Job) => Promise<void>) => {
      captured.fn = fn;
      return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    }),
    capturedProcessor: captured,
    articleCreateMock: vi.fn(),
    traductionCreateMock: vi.fn(),
    cgUpdateMock: vi.fn().mockResolvedValue(undefined),
    enqueueIndexingMock: vi.fn(),
    txJobUpdateMany: vi.fn(),
    ficheUpdateMany: vi.fn(),
    cgUpdateManyMock: vi.fn(),
    planAllumeMock: vi.fn(),
    intentionLire: vi.fn(),
    intentionMaj: vi.fn(),
  };
});

const { MockDelayedError } = vi.hoisted(() => {
  class MockDelayedErrorInner extends Error {
    constructor(message = "bullmq:movedToDelayed") {
      super(message);
      this.name = "DelayedError";
    }
  }
  return { MockDelayedError: MockDelayedErrorInner };
});
// Question fermée au vérificateur avant une publication sans relecture : testée dans
// `content-publish-worker-plan-365.spec.ts` ; ici « rien à signaler ».
vi.mock("@/server/content-gen/quality/question-finale-io", () => ({
  retenueParQuestionFinale: async () => null,
}));

vi.mock("bullmq", () => ({
  Worker: workerCtorMock,
  Queue: vi.fn(() => ({ add: vi.fn().mockResolvedValue(undefined) })),
  DelayedError: MockDelayedError,
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    article: {
      create: articleCreateMock,
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({}),
    },
    articleTagOnArticle: {
      deleteMany: vi.fn().mockResolvedValue({}),
      createMany: vi.fn().mockResolvedValue({}),
    },
    articleTag: { upsert: vi.fn().mockResolvedValue({ id: "tag-1" }) },
    articleTranslation: {
      update: vi.fn().mockResolvedValue({}),
      create: traductionCreateMock,
    },
    contentGenJob: {
      update: vi.fn().mockResolvedValue({}),
      updateMany: txJobUpdateMany,
    },
  };
  const prisma = {
    article: { count: vi.fn().mockResolvedValue(0), findFirst: vi.fn().mockResolvedValue(null) },
    reviewQueue: {
      findUnique: reviewFindMock,
      update: vi.fn().mockResolvedValue(undefined),
      updateMany: ficheUpdateMany,
    },
    contentGenJob: { update: cgUpdateMock, updateMany: cgUpdateManyMock },
    articleTranslation: { findFirst: vi.fn().mockResolvedValue(null) },
    contentIntention: { findUnique: intentionLire, updateMany: intentionMaj },
    articleSlugHistory: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  };
  return { prisma };
});

vi.mock("@/server/content-gen/plan-365/plan-365-io", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  planAllumePourPublicationIo: planAllumeMock,
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
  // Variante stricte (C44 lot 2) : même source ; « ligne absente » = défaut rendu tel quel.
  readContentGenConfigStricte: async (k: string, def: unknown) => {
    const v = await readConfigMock(k, def);
    return { lecture: "ok", valeur: v, ligneAbsente: v === def };
  },
}));
// Coupe-circuit lu en fail-safe par le worker (#4085) : ici, éteint.
vi.mock("@/server/content-gen/config-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/config-store")>()),
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn().mockResolvedValue(undefined),
  logStepError: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/content-gen/images/inject-body-images", () => ({
  injectBodyImages: vi.fn(async (html: string) => html),
}));
vi.mock("@/server/content-gen/links/inject-deep-links", () => ({
  injectDeepArticleLinks: vi.fn(async (html: string) => html),
}));
vi.mock("@/server/content-gen/lib/category-mapper", () => ({
  resolveCategoryIdForSector: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForTier1: enqueueIndexingMock,
}));
vi.mock("@/server/content-gen/shared/revalidate-content", () => ({
  revalidateContent: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/server/content-gen/generators/blog-from-rss", () => ({
  enrichOutputWithNewsArticleJsonLd: vi.fn().mockReturnValue({}),
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    incr: vi.fn().mockResolvedValue(1),
    decr: vi.fn().mockResolvedValue(0),
    expire: vi.fn().mockResolvedValue(1),
  },
}));

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean };

const JOB = {
  data: { reviewQueueId: "rq-1", promoteToTier1: false },
  id: "pub-1",
  token: "t",
  moveToDelayed: vi.fn(),
} as unknown as Job<PublishJobData>;

const POLITIQUE_LIBRE = {
  publicationSansRelectureAutorisee: true,
  factoryAutoPublishAllBlogTypes: true,
  // C44 lot 2 (R7) : interrupteur du blog coupé, ces tests figent la relecture d’avant.
  publicationAutoBlog: false,
};
const publiable = {
  verdict: "publiable",
  note: 100,
  seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
  motifs: [],
  criteres: [{ id: "B01", statut: "ok" }],
};
const ANNULATION = new Date("2026-12-02T08:00:00.000Z");

function revue(opts: {
  statutJob: string;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  statutFiche?: string;
  completedAt?: Date | null;
  inputPayload?: Record<string, unknown>;
}) {
  return {
    id: "rq-1",
    status: opts.statutFiche ?? "approved",
    reviewedBy: opts.reviewedBy ?? null,
    reviewedAt: opts.reviewedAt ?? null,
    job: {
      id: "cg-1",
      status: opts.statutJob,
      completedAt:
        opts.completedAt !== undefined
          ? opts.completedAt
          : opts.statutJob === "cancelled"
            ? ANNULATION
            : null,
      contentType: "blog_from_title",
      factCheckScore: null,
      outputJsonRaw: {
        title: "Le coût d'une formation IA expliqué aux dirigeants",
        slug: "titre",
        body: "x",
        metaTitle: "Coût d'une formation IA : le vrai budget",
        metaDescription:
          "Combien coûte une formation à l'IA pour une entreprise, ce qui change le prix et comment comparer les offres avant de décider pour votre équipe.",
        bodyHtml:
          "<h2>Le prix</h2><p>Le coût moyen reste modéré selon les cas.</p><h2>Les critères</h2><p>Comparer.</p><h2>La suite</h2><p>Décider.</p>",
        factCheckClaudePasse: true,
      },
      inputPayload: opts.inputPayload ?? { title: "Titre" },
    },
  };
}

async function lancer(
  porteMock = vi.fn().mockResolvedValue({ action: "publier", verdict: publiable }),
) {
  vi.resetModules();
  vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
    appliquerPointFinalPorte: porteMock,
  }));
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  return (capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>)(JOB);
}

const statutsFicheEcrits = () =>
  ficheUpdateMany.mock.calls.map((c) => (c[0] as { data: { status?: string } }).data.status);

// Le premier import à froid du worker dépasse 5 s sur une machine CI chargée avec couverture.
describe("publication d'un job annulé", { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    articleCreateMock.mockReset();
    traductionCreateMock.mockReset();
    traductionCreateMock.mockResolvedValue({});
    articleCreateMock.mockImplementation(async (a: { data: { indexationTier?: string } }) => ({
      id: "art-1",
      slug: "titre",
      indexationTier: a.data.indexationTier,
    }));
    enqueueIndexingMock.mockReset();
    enqueueIndexingMock.mockResolvedValue({
      url: "x",
      indexnowEnqueued: true,
      googleEnqueued: false,
    });
    txJobUpdateMany.mockReset();
    txJobUpdateMany.mockResolvedValue({ count: 1 });
    ficheUpdateMany.mockReset();
    ficheUpdateMany.mockResolvedValue({ count: 1 });
    cgUpdateMock.mockClear();
    cgUpdateManyMock.mockReset();
    cgUpdateManyMock.mockResolvedValue({ count: 1 });
    planAllumeMock.mockReset();
    planAllumeMock.mockResolvedValue(true);
    readConfigMock.mockReset();
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies" ? POLITIQUE_LIBRE : def,
    );
    process.env.MAX_PUBLISH_PER_DAY = "30";
    process.env.CONTENT_GEN_FACTCHECK_CLAUDE = "true";
    process.env.CONTENT_GEN_BLOG_CLAUDE = "true";
    process.env.CONTENT_GEN_CLAUDE_TYPES = "blog_from_title";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
  });

  it("10. job annulé, aucune approbation postérieure : pas d'article, fiche `pending`", async () => {
    reviewFindMock.mockResolvedValue(revue({ statutJob: "cancelled" }));
    await lancer();
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(enqueueIndexingMock).not.toHaveBeenCalled();
    expect(statutsFicheEcrits()).toContain("pending");
    expect(statutsFicheEcrits()).not.toContain("rejected");
  });

  it("10bis. fiche `promoted_t1` d'un job annulé avant la promotion : pas d'article non plus", async () => {
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "cancelled",
        statutFiche: "promoted_t1",
        reviewedBy: "relecteur-test",
        reviewedAt: new Date(ANNULATION.getTime() - 60_000),
      }),
    );
    await lancer();
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(statutsFicheEcrits()).toContain("pending");
  });

  it("11. annulation pendant la transaction : rien de publié, ni `failed`, ni indexation", async () => {
    reviewFindMock.mockResolvedValue(revue({ statutJob: "approved" }));
    txJobUpdateMany.mockResolvedValue({ count: 0 }); // annulé entre la lecture et l'écriture
    await expect(lancer()).resolves.toBeUndefined();
    expect(enqueueIndexingMock).not.toHaveBeenCalled();
    const ecrits = cgUpdateMock.mock.calls.map(
      (c) => (c[0] as { data: { status?: string } }).data.status,
    );
    expect(ecrits).not.toContain("failed");
    expect(ecrits).not.toContain("published");
    expect(statutsFicheEcrits()).toContain("pending");
  });

  it.each(["queued", "running", "generating_text", "quality_improving"])(
    "12. annulé puis relancé (job « %s »), sans article : l'ancien texte ne se publie pas, fiche `pending`",
    async (statutJob) => {
      reviewFindMock.mockResolvedValue(revue({ statutJob, reviewedBy: "relecteur-test" }));
      await lancer();
      expect(articleCreateMock).not.toHaveBeenCalled();
      expect(enqueueIndexingMock).not.toHaveBeenCalled();
      expect(statutsFicheEcrits()).toContain("pending");
    },
  );

  it.each(["approved", "publishing", "needs_review", "failed"])(
    "12bis. non-régression : job « %s » sans article → publié",
    async (statutJob) => {
      reviewFindMock.mockResolvedValue(revue({ statutJob, reviewedBy: "relecteur-test" }));
      await lancer().catch(() => undefined);
      expect(articleCreateMock).toHaveBeenCalledTimes(1);
    },
  );

  it("13. `completedAt` nul sur un job annulé : l'approbation ne compte pas comme postérieure", async () => {
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "cancelled",
        completedAt: null,
        reviewedBy: "relecteur-test",
        reviewedAt: new Date(ANNULATION.getTime() + 60_000),
      }),
    );
    await lancer();
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(statutsFicheEcrits()).toContain("pending");
  });

  it("14. annulation PENDANT une porte : le statut annulé n'est pas écrasé, fiche `pending`, rien publié", async () => {
    // Porte « plan 365 sans humain » : retenue sur `needs_review`. L'écriture est conditionnée au
    // statut lu à l'entrée ; `count: 0` = annulé entre-temps.
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "approved",
        inputPayload: { title: "Titre", plan365: { id: "E01", n: 1 } },
      }),
    );
    cgUpdateManyMock.mockResolvedValue({ count: 0 });
    await lancer();
    expect(cgUpdateManyMock).toHaveBeenCalledWith({
      where: { id: "cg-1", status: "approved" },
      data: { status: "needs_review", errorMessage: "relecture_humaine_plan_365" },
    });
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(statutsFicheEcrits()).toContain("pending");
    // Aucune note de retenue n'est écrite par-dessus : seule la remise `pending` de la fiche.
    const notes = (ficheUpdateMany.mock.calls as Array<[{ data: { reviewNotes?: string } }]>).map(
      (c) => c[0].data.reviewNotes ?? "",
    );
    expect(notes.some((n) => n.includes("plan 365"))).toBe(false);
  });

  it("14bis. porte sans annulation : la retenue s'écrit comme avant", async () => {
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "approved",
        inputPayload: { title: "Titre", plan365: { id: "E01", n: 1 } },
      }),
    );
    await lancer();
    expect(cgUpdateManyMock).toHaveBeenCalledWith({
      where: { id: "cg-1", status: "approved" },
      data: { status: "needs_review", errorMessage: "relecture_humaine_plan_365" },
    });
    expect(articleCreateMock).not.toHaveBeenCalled();
  });

  it("14ter. plan 365 éteint, annulation PENDANT la porte : statut annulé non écrasé, fiche `pending`, aucune note de retenue", async () => {
    planAllumeMock.mockResolvedValue(false);
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "approved",
        inputPayload: { title: "Titre", plan365: { id: "E01", n: 1 } },
      }),
    );
    cgUpdateManyMock.mockResolvedValue({ count: 0 });
    await lancer();
    expect(cgUpdateManyMock).toHaveBeenCalledWith({
      where: { id: "cg-1", status: "approved" },
      data: { status: "needs_review", errorMessage: "plan365_auto_plan_eteint" },
    });
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(statutsFicheEcrits()).toContain("pending");
    const notes = (ficheUpdateMany.mock.calls as Array<[{ data: { reviewNotes?: string } }]>).map(
      (c) => c[0].data.reviewNotes ?? "",
    );
    expect(notes.some((n) => n.includes("plan éteint"))).toBe(false);
  });

  it("14quater. plan 365 éteint, sans annulation : job retenu en `needs_review`, aucun article", async () => {
    planAllumeMock.mockResolvedValue(false);
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "approved",
        inputPayload: { title: "Titre", plan365: { id: "E01", n: 1 } },
      }),
    );
    await lancer();
    expect(cgUpdateManyMock).toHaveBeenCalledWith({
      where: { id: "cg-1", status: "approved" },
      data: { status: "needs_review", errorMessage: "plan365_auto_plan_eteint" },
    });
    expect(articleCreateMock).not.toHaveBeenCalled();
  });

  it("non-régression : approbation humaine POSTÉRIEURE à l'annulation → publiée", async () => {
    reviewFindMock.mockResolvedValue(
      revue({
        statutJob: "cancelled",
        reviewedBy: "relecteur-test",
        reviewedAt: new Date(ANNULATION.getTime() + 60_000),
      }),
    );
    await lancer().catch(() => undefined);
    expect(articleCreateMock).toHaveBeenCalledTimes(1);
  });

  describe("porte qualité allumée : intention déclarée puis rendue", () => {
    const CLE = "cout dirigeant explique formation ia";
    const RESERVATION = { requeteNormalisee: CLE, etat: "reservee", source: "porte:cg-1" };
    beforeEach(() => {
      vi.stubEnv("CONTENT_PORTE_QUALITE", "true");
      vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
      intentionLire.mockReset();
      intentionLire.mockResolvedValue({
        requeteNormalisee: CLE,
        etat: "libre",
        pageProprietaire: null,
        source: null,
      });
      intentionMaj.mockReset();
      intentionMaj.mockResolvedValue({ count: 1 });
      reviewFindMock.mockResolvedValue(
        revue({ statutJob: "approved", reviewedBy: "relecteur-test" }),
      );
    });
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("retenu : réservée pour ce job, sortie complétée en mémoire, puis réservation rendue", async () => {
      const porte = vi
        .fn()
        .mockResolvedValue({ action: "retenir", code: "porte_b13", raison: "r" });
      await lancer(porte);
      expect((porte.mock.calls[0] as unknown[])[2]).toMatchObject({
        primaryKeyword: "Le coût d'une formation IA expliqué aux dirigeants",
      });
      expect(intentionMaj).toHaveBeenNthCalledWith(1, {
        where: { requeteNormalisee: CLE, etat: "libre" },
        data: { etat: "reservee", source: "porte:cg-1" },
      });
      expect(intentionMaj).toHaveBeenNthCalledWith(2, {
        where: RESERVATION,
        data: { etat: "libre" },
      });
      expect(articleCreateMock).not.toHaveBeenCalled();
      expect(JSON.stringify(cgUpdateManyMock.mock.calls)).not.toContain("primaryKeyword");
    });

    it("liens internes absents : complétés avant la porte, et le texte jugé est le texte publié", async () => {
      const porte = vi.fn().mockResolvedValue({ action: "publier", verdict: publiable });
      await lancer(porte);
      const juge = (porte.mock.calls[0] as unknown[])[2] as { bodyHtml: string };
      const liens = new Set([...juge.bodyHtml.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]));
      expect(liens.size).toBeGreaterThanOrEqual(3);
      const publie = (traductionCreateMock.mock.calls[0] as [{ data: { body: string } }])[0].data
        .body;
      for (const lien of liens) expect(publie).toContain(`href="${lien}"`);
    });

    it("publié : la réservation est gardée", async () => {
      await lancer();
      expect(articleCreateMock).toHaveBeenCalledTimes(1);
      expect(intentionMaj).toHaveBeenCalledTimes(1);
    });

    it("réservée par un autre contenu : rien n'est écrit ni rendu", async () => {
      intentionLire.mockResolvedValue({ ...RESERVATION, source: "porte:autre" });
      await lancer(vi.fn().mockResolvedValue({ action: "retenir", code: "b05", raison: "r" }));
      expect(intentionMaj).not.toHaveBeenCalled();
    });

    it("porte éteinte : registre jamais lu, sortie transmise telle quelle", async () => {
      vi.stubEnv("CONTENT_PORTE_QUALITE", "false");
      const porte = vi.fn().mockResolvedValue({ action: "publier", verdict: publiable });
      await lancer(porte);
      expect(intentionLire).not.toHaveBeenCalled();
      expect((porte.mock.calls[0] as unknown[])[2]).not.toHaveProperty("primaryKeyword");
      const transmis = (porte.mock.calls[0] as unknown[])[2] as { bodyHtml: string };
      expect(transmis.bodyHtml).not.toContain("href=");
    });
  });
});
