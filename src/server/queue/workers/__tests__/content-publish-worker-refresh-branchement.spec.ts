// @vitest-environment node
/**
 * F130 — branchement RÉEL du refresh dans le worker de publication (Prisma simulé) : le corps écrit
 * en base reprend la figure créditée de l'ancien corps, et les métas déjà prises excluent l'article
 * remplacé (2e argument de `lireMetasPrises`).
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
  killMock,
  revalidateMock,
  articleFindFirstMock,
  redisIncrMock,
  translationFindFirstMock,
  translationUpdateMock,
  articleUpdateMock,
  metasPrisesMock,
  ficheUpdateManyMock,
  jobUpdateManyMock,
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
    killMock: vi.fn(),
    revalidateMock: vi.fn(),
    articleFindFirstMock: vi.fn(),
    redisIncrMock: vi.fn(),
    translationFindFirstMock: vi.fn(),
    translationUpdateMock: vi.fn(),
    articleUpdateMock: vi.fn(),
    metasPrisesMock: vi.fn(),
    ficheUpdateManyMock: vi.fn(),
    jobUpdateManyMock: vi.fn(),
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
  Queue: vi.fn(() => ({ add: vi.fn().mockResolvedValue(undefined) })),
  DelayedError: MockDelayedError,
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    article: {
      create: articleCreateMock,
      findFirst: vi.fn().mockResolvedValue(null),
      update: articleUpdateMock,
    },
    articleTagOnArticle: {
      deleteMany: vi.fn().mockResolvedValue({}),
      createMany: vi.fn().mockResolvedValue({}),
    },
    articleTag: { upsert: vi.fn().mockResolvedValue({ id: "tag-1" }) },
    articleTranslation: {
      update: translationUpdateMock,
      create: vi.fn().mockResolvedValue({}),
    },
    contentGenJob: {
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const prisma = {
    article: {
      count: vi.fn().mockResolvedValue(0),
      findFirst: articleFindFirstMock,
      findUnique: vi.fn().mockResolvedValue({ qualityScore: 80, featuredImage: null }),
    },
    reviewQueue: {
      findUnique: reviewFindMock,
      update: vi.fn().mockResolvedValue(undefined),
      updateMany: ficheUpdateManyMock,
    },
    contentGenJob: { update: cgUpdateMock, updateMany: jobUpdateManyMock },
    articleTranslation: { findFirst: translationFindFirstMock },
    articleSlugHistory: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  };
  return { prisma };
});

// Le coupe-circuit est lu en fail-SAFE (lot F2) : ces tests exercent le reste de la publication.
vi.mock("@/server/content-gen/config-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/config-store")>()),
  readKillSwitchFailSafe: () => killMock(),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({ readContentGenConfig: readConfigMock }));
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
  revalidateContent: revalidateMock,
}));
vi.mock("@/server/content-gen/generators/blog-from-rss", () => ({
  enrichOutputWithNewsArticleJsonLd: vi.fn().mockReturnValue({}),
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    incr: redisIncrMock,
    decr: vi.fn().mockResolvedValue(0),
    expire: vi.fn().mockResolvedValue(1),
  },
}));

const { regenerableMock } = vi.hoisted(() => ({ regenerableMock: vi.fn() }));
vi.mock("@/server/content-gen/lib/article-regenerable", () => ({
  articleRegenerable: regenerableMock,
}));

vi.mock("@/server/content-gen/quality/metas-publication-io", () => ({
  lireMetasPrises: metasPrisesMock,
}));

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean };

const JOB = () =>
  ({
    data: { reviewQueueId: "rq-1", promoteToTier1: false },
    id: "pub-1",
    token: "t",
    moveToDelayed: vi.fn().mockResolvedValue(undefined),
  }) as unknown as Job<PublishJobData>;

const FIGURE =
  '<figure><img src="https://images.unsplash.com/photo-abc123?w=1600" alt="Atelier de couture" loading="lazy" width="1600" height="1067" />' +
  '<figcaption>Photo : <a href="https://unsplash.com/@auteur">Auteur</a> sur <a href="https://unsplash.com/?utm_source=axion-ia">Unsplash</a></figcaption></figure>';
const NOUVEAU_CORPS = Array.from(
  { length: 5 },
  (_, i) => `<h2>Section ${i + 1}</h2><p>Texte ${i + 1}</p>`,
).join("");

const revueRefresh = {
  id: "rq-1",
  status: "approved",
  reviewedBy: "relecteur-1",
  reviewedAt: new Date("2026-05-21T07:00:00.000Z"),
  job: {
    id: "cg-1",
    status: "approved",
    contentType: "blog_from_title",
    completedAt: null,
    factCheckScore: null,
    outputJsonRaw: { title: "Titre", slug: "titre", bodyHtml: NOUVEAU_CORPS },
    inputPayload: { title: "Titre", refreshArticleId: "art-1" },
  },
};

async function processeur() {
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  return capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>;
}

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-21T08:00:00.000Z"));
  for (const m of [
    reviewFindMock,
    articleCreateMock,
    killMock,
    revalidateMock,
    articleFindFirstMock,
    redisIncrMock,
    cgUpdateMock,
    enqueueIndexingMock,
    translationFindFirstMock,
    translationUpdateMock,
    articleUpdateMock,
    metasPrisesMock,
  ])
    m.mockReset();
  ficheUpdateManyMock.mockReset();
  ficheUpdateManyMock.mockResolvedValue({ count: 0 });
  jobUpdateManyMock.mockReset();
  jobUpdateManyMock.mockResolvedValue({ count: 1 });
  regenerableMock.mockReset();
  regenerableMock.mockResolvedValue({ ok: true });
  killMock.mockResolvedValue({ active: false });
  revalidateMock.mockResolvedValue({ ok: true });
  articleFindFirstMock.mockResolvedValue(null);
  redisIncrMock.mockResolvedValue(1);
  cgUpdateMock.mockResolvedValue({});
  enqueueIndexingMock.mockResolvedValue({
    url: "x",
    indexnowEnqueued: true,
    googleEnqueued: false,
  });
  translationUpdateMock.mockResolvedValue({});
  articleUpdateMock.mockResolvedValue({ id: "art-1" });
  metasPrisesMock.mockResolvedValue({
    titres: new Set(),
    metaTitres: new Set(),
    metaDescriptions: new Set(),
  });
  translationFindFirstMock.mockResolvedValue({
    id: "tr-1",
    slug: "titre-ancien",
    excerpt: null,
    metaDescription: null,
    body: `<h2>Avant</h2><p>Ancien</p>${FIGURE}<p>suite</p>`,
  });
  reviewFindMock.mockResolvedValue(revueRefresh);
  readConfigMock.mockReset();
  readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
  process.env.MAX_PUBLISH_PER_DAY = "30";
});
afterEach(() => vi.useRealTimers());

describe("publication d'un refresh (F130)", () => {
  it("le corps écrit en base contient la figure créditée de l'ancien corps, alt et liens intacts", async () => {
    await (
      await processeur()
    )(JOB());
    expect(translationUpdateMock).toHaveBeenCalledTimes(1);
    const corps = translationUpdateMock.mock.calls[0]![0].data.body as string;
    expect(corps).toContain(FIGURE);
    expect(corps).toContain("Section 1");
    expect(articleCreateMock).not.toHaveBeenCalled();
  });

  it("lireMetasPrises reçoit l'article remplacé en 2e argument", async () => {
    await (
      await processeur()
    )(JOB());
    expect(metasPrisesMock).toHaveBeenCalledTimes(1);
    expect(metasPrisesMock.mock.calls[0]![1]).toBe("art-1");
  });

  it("article écrit à la main : refresh refusé, job en failed, rien n'est écrit sur l'article", async () => {
    regenerableMock.mockResolvedValue({
      ok: false,
      motif: "depot_manuel",
      message: "Article rédigé par un humain",
    });
    await (
      await processeur()
    )(JOB());
    expect(regenerableMock).toHaveBeenCalledWith("art-1");
    expect(translationUpdateMock).not.toHaveBeenCalled();
    expect(articleUpdateMock).not.toHaveBeenCalled();
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(jobUpdateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          status: "failed",
          errorMessage: "Article rédigé par un humain",
          completedAt: expect.any(Date),
        },
      }),
    );
    // Fiche approuvée OU promue : les deux reviennent dans la file « À valider ».
    expect(ficheUpdateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rq-1", status: { in: ["approved", "promoted_t1"] } },
        data: expect.objectContaining({ status: "pending" }),
      }),
    );
  });

  it("republication d'un article déjà rafraîchi : le contrôle passe sans jobCourant, la mise à jour a lieu", async () => {
    regenerableMock.mockResolvedValue({ ok: true });
    await (
      await processeur()
    )(JOB());
    expect(regenerableMock.mock.calls[0]).toEqual(["art-1"]);
    expect(translationUpdateMock).toHaveBeenCalledTimes(1);
  });
});
