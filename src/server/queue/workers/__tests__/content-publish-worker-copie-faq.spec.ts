/**
 * AUD-L17a — réglage pour arrêter la copie des questions de FAQ d'un article en pages à part,
 * livré éteint : la mise en file `content-qa-extract` n'est sautée que si
 * CONTENU_SANS_COPIE_FAQ_V1 vaut « true ».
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
  queueAddMock,
  logStepMock,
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
    queueAddMock: vi.fn(),
    logStepMock: vi.fn(),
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

vi.mock("bullmq", () => ({
  Worker: workerCtorMock,
  // Chaque ajout est noté avec le nom de sa file.
  Queue: vi.fn((file: string) => ({
    add: vi.fn(async (...args: unknown[]) => {
      queueAddMock(file, ...args);
    }),
  })),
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
  logStep: logStepMock,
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

const FAQ = [
  { question: "Combien coûte la formation ?", answer: "Sur devis, après un échange." },
  { question: "Qui peut la suivre ?", answer: "Les équipes des TPE et PME." },
];

const REVUE = {
  id: "rq-1",
  status: "approved",
  reviewedBy: "will",
  job: {
    id: "cg-1",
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
      faqJson: FAQ,
    },
    inputPayload: { title: "Titre" },
  },
};

async function publier() {
  vi.resetModules();
  vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
    appliquerPointFinalPorte: vi.fn().mockResolvedValue({ action: "inerte" }),
  }));
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  await (capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>)(JOB);
}

// Le premier import du worker (à froid) dépasse les 5 s par défaut.
vi.setConfig({ testTimeout: 60_000 });

const ajouts = (file: string) => queueAddMock.mock.calls.filter((c) => c[0] === file);

describe("content-publish-worker — copie des questions de FAQ (AUD-L17a)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    delete process.env.CONTENU_SANS_COPIE_FAQ_V1;
    reviewFindMock.mockReset();
    reviewFindMock.mockResolvedValue(REVUE);
    articleCreateMock.mockReset();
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
    readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
    queueAddMock.mockReset();
    logStepMock.mockReset();
    logStepMock.mockResolvedValue(undefined);
    process.env.MAX_PUBLISH_PER_DAY = "30";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    delete process.env.CONTENU_SANS_COPIE_FAQ_V1;
  });

  /** La copie telle qu'elle a lieu sans réglage : mêmes données, même identifiant de job. */
  function attendreCopie() {
    expect(articleCreateMock.mock.calls[0]![0].data).toMatchObject({ faqJson: FAQ });
    expect(ajouts("content-qa-extract")).toEqual([
      [
        "content-qa-extract",
        "extract",
        {
          articleId: "art-1",
          contentGenJobId: "cg-1",
          articleSlug: "titre",
          articleTitle: REVUE.job.outputJsonRaw.title,
          faqs: FAQ,
        },
        { jobId: "qa-extract-cg-1" },
      ],
    ]);
    expect(logStepMock).toHaveBeenCalledWith(
      "cg-1",
      "qa_extract",
      "Q/R extraction enqueued post-publish",
      { article_id: "art-1", faq_count: 2 },
    );
  }

  it("variable absente : la copie continue", async () => {
    await publier();
    attendreCopie();
  });

  it.each(["false", "1", "TRUE", ""])(
    "valeur non reconnue « %s » : la copie continue",
    async (v) => {
      process.env.CONTENU_SANS_COPIE_FAQ_V1 = v;
      await publier();
      attendreCopie();
    },
  );

  it("variable à « true » : rien en file d'extraction, article publié avec son faqJson", async () => {
    process.env.CONTENU_SANS_COPIE_FAQ_V1 = "true";
    await publier();
    expect(articleCreateMock).toHaveBeenCalledTimes(1);
    expect(articleCreateMock.mock.calls[0]![0].data).toMatchObject({
      status: "published",
      faqJson: FAQ,
    });
    expect(ajouts("content-qa-extract")).toEqual([]);
    expect(logStepMock).toHaveBeenCalledWith(
      "cg-1",
      "qa_extract",
      "Copie des questions sautée par réglage",
      { article_id: "art-1", faq_count: 2 },
    );
    // Les autres suites de la publication ne bougent pas.
    expect(ajouts("content-fact-check")).toHaveLength(1);
    expect(enqueueIndexingMock).toHaveBeenCalledTimes(1);
  });
});
