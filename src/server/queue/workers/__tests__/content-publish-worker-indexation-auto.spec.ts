/**
 * PR 3623 — indexation automatique des articles de blog vérifiés, testée AU NIVEAU DU WORKER.
 *
 * Le worker calcule `doubleConditionArticleVerifiee(...)` puis le passe à `tierNaissancePublication`,
 * dont le résultat est écrit dans `article.create({ data: { indexationTier } })`. Ces tests lisent
 * ce champ : si le branchement du worker est retiré, le tier redevient « tier_2_noindex_follow »
 * et les cas « indexable » rougissent.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const {
  reviewFindMock,
  readConfigMock,
  workerCtorMock,
  capturedProcessor,
  articleCreateMock,
  cgUpdateMock,
  enqueueIndexingMock,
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
    cgUpdateMock: vi.fn().mockResolvedValue(undefined),
    enqueueIndexingMock: vi.fn(),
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
      create: vi.fn().mockResolvedValue({}),
    },
    contentGenJob: {
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const prisma = {
    article: { count: vi.fn().mockResolvedValue(0), findFirst: vi.fn().mockResolvedValue(null) },
    reviewQueue: { findUnique: reviewFindMock, update: vi.fn().mockResolvedValue(undefined) },
    contentGenJob: { update: cgUpdateMock, updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    articleTranslation: { findFirst: vi.fn().mockResolvedValue(null) },
    articleSlugHistory: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  };
  return { prisma };
});

// Le coupe-circuit est lu en fail-SAFE (lot F2) : ces tests exercent le reste de la publication.
vi.mock("@/server/content-gen/config-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/config-store")>()),
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
  // Variante stricte (C44 lot 2) : même source ; « ligne absente » = défaut rendu tel quel.
  readContentGenConfigStricte: async (k: string, def: unknown) => {
    const v = await readConfigMock(k, def);
    return { lecture: "ok", valeur: v, ligneAbsente: v === def };
  },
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
  // C44 lot 2 (R7) : interrupteur du blog coupé, ces tests figent la voie « politique libre » d’avant.
  publicationAutoBlog: false,
};
const publiable = {
  verdict: "publiable",
  note: 100,
  seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
  motifs: [],
  criteres: [{ id: "B01", statut: "ok" }],
};
const ENV_VERIF: Record<string, string> = {
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
};

function revue(opts: { reviewedBy?: string | null; contentType?: string; marqueur?: boolean }) {
  return {
    id: "rq-1",
    status: "approved",
    reviewedBy: opts.reviewedBy ?? null,
    job: {
      id: "cg-1",
      contentType: opts.contentType ?? "blog_from_title",
      factCheckScore: null,
      outputJsonRaw: {
        title: "Le coût d'une formation IA expliqué aux dirigeants",
        slug: "titre",
        body: "x",
        metaTitle: "Coût d'une formation IA : le vrai budget",
        metaDescription:
          "Combien coûte une formation à l'IA pour une entreprise, ce qui change le prix et comment comparer les offres avant de décider pour votre équipe.",
        // Trois H2 : l'écran SEO avant publication (audit § 6) exige 3 à 8 sections.
        bodyHtml:
          "<h2>Le prix</h2><p>Le coût moyen reste modéré selon les cas.</p><h2>Les critères</h2><p>Comparer.</p><h2>La suite</h2><p>Décider.</p>",
        ...(opts.marqueur === false ? {} : { factCheckClaudePasse: true }),
      },
      // Pas de plan365 : seule la voie « article » peut ouvrir l'indexation.
      inputPayload: { title: "Titre" },
    },
  };
}

async function lancer(issuePorte: unknown) {
  vi.resetModules();
  vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
    appliquerPointFinalPorte: vi.fn().mockResolvedValue(issuePorte),
  }));
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  await (capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>)(JOB).catch(
    () => undefined,
  );
}

function tierEcrit(): string | undefined {
  const appel = articleCreateMock.mock.calls[0]?.[0] as
    { data: { indexationTier?: string } } | undefined;
  return appel?.data.indexationTier;
}

describe("content-publish-worker — indexation automatique des articles vérifiés (#3623)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    articleCreateMock.mockReset();
    // Le vrai `create` renvoie la ligne écrite : le worker relit `article.indexationTier`.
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
    readConfigMock.mockReset();
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies" ? POLITIQUE_LIBRE : def,
    );
    process.env.MAX_PUBLISH_PER_DAY = "30";
    Object.assign(process.env, ENV_VERIF);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    for (const k of Object.keys(ENV_VERIF)) delete process.env[k];
  });

  it("article de blog vérifié (faits + porte), sans humain : naît indexable et part à l'indexation", async () => {
    reviewFindMock.mockResolvedValue(revue({}));
    await lancer({ action: "publier", verdict: publiable });
    expect(articleCreateMock).toHaveBeenCalledTimes(1);
    expect(tierEcrit()).toBe("tier_1_indexable");
    expect(enqueueIndexingMock).toHaveBeenCalled();
  });

  it("vérification des faits sans verdict : retenu en relecture, rien d'indexable", async () => {
    reviewFindMock.mockResolvedValue(revue({ marqueur: false }));
    await lancer({ action: "publier", verdict: publiable });
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(enqueueIndexingMock).not.toHaveBeenCalled();
  });

  it("porte « a_corriger » : jamais indexable", async () => {
    reviewFindMock.mockResolvedValue(revue({}));
    await lancer({ action: "publier", verdict: { ...publiable, verdict: "a_corriger" } });
    expect(tierEcrit()).toBe("tier_2_noindex_follow");
  });

  it("porte « publiable » avec un critère toléré : jamais indexable", async () => {
    reviewFindMock.mockResolvedValue(revue({}));
    await lancer({
      action: "publier",
      verdict: { ...publiable, criteres: [{ id: "B05", statut: "non_evalue" }] },
    });
    expect(tierEcrit()).toBe("tier_2_noindex_follow");
  });

  it("actualité RSS : reste en tier 2, même avec CONTENT_GEN_CLAUDE_TYPES=tous", async () => {
    process.env.CONTENT_GEN_CLAUDE_TYPES = "tous";
    reviewFindMock.mockResolvedValue(revue({ contentType: "blog_from_rss" }));
    await lancer({ action: "publier", verdict: publiable });
    expect(tierEcrit()).toBe("tier_2_noindex_follow");
  });

  it("relu par un humain : indexable (voie historique, inchangée)", async () => {
    reviewFindMock.mockResolvedValue(revue({ reviewedBy: "will", marqueur: false }));
    await lancer({ action: "inerte" });
    expect(tierEcrit()).toBe("tier_1_indexable");
  });
});
