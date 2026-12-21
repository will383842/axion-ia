/**
 * Correction n°3 (PR-1) : le worker n'écrit JAMAIS un metaTitle vide (`""`) en base : `|| null`
 * (création, content-publish-worker.ts ~l.2050, et rafraîchissement ~l.2033). Remettre
 * `metaTitle` tel quel fait rougir ces tests.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const {
  reviewFindMock,
  readConfigMock,
  workerCtorMock,
  capturedProcessor,
  articleCreateMock,
  cgUpdateMock,
  enqueueIndexingMock,
  translationCreateMock,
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
    translationCreateMock: vi.fn().mockResolvedValue({}),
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
      update: vi.fn().mockResolvedValue({}),
    },
    articleTagOnArticle: {
      deleteMany: vi.fn().mockResolvedValue({}),
      createMany: vi.fn().mockResolvedValue({}),
    },
    articleTag: { upsert: vi.fn().mockResolvedValue({ id: "tag-1" }) },
    articleTranslation: {
      update: vi.fn().mockResolvedValue({}),
      create: translationCreateMock,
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

// Premier import à froid du worker : plus long que les 5 s par défaut.
vi.setConfig({ testTimeout: 30_000 });

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean };

const JOB = {
  data: { reviewQueueId: "rq-1", promoteToTier1: false },
  id: "pub-1",
  token: "t",
  moveToDelayed: vi.fn(),
} as unknown as Job<PublishJobData>;

const revue = (metaTitle: string) => ({
  id: "rq-1",
  status: "approved",
  // Relu par un humain : l'écran SEO avant publication (qui refuse un metaTitle vide) est sauté.
  reviewedBy: "will",
  job: {
    id: "cg-1",
    contentType: "blog_from_title",
    factCheckScore: null,
    outputJsonRaw: {
      title: "Le coût d'une formation IA expliqué aux dirigeants",
      slug: "titre",
      body: "x",
      metaTitle,
      metaDescription:
        "Combien coûte une formation à l'IA pour une entreprise, ce qui change le prix et comment comparer les offres avant de décider pour votre équipe.",
      bodyHtml:
        "<h2>Le prix</h2><p>Le coût moyen reste modéré selon les cas.</p><h2>Les critères</h2><p>Comparer.</p><h2>La suite</h2><p>Décider.</p>",
    },
    inputPayload: { title: "Titre" },
  },
});

async function lancer() {
  vi.resetModules();
  vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
    appliquerPointFinalPorte: vi.fn().mockResolvedValue({ action: "inerte" }),
  }));
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  await (capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>)(JOB).catch(
    () => undefined,
  );
}

const metaTitleEcrit = (): unknown =>
  (translationCreateMock.mock.calls[0]?.[0] as { data: { metaTitle?: unknown } } | undefined)?.data
    .metaTitle;

describe("content-publish-worker : metaTitle vide jamais écrit tel quel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    articleCreateMock.mockReset();
    articleCreateMock.mockResolvedValue({
      id: "art-1",
      slug: "titre",
      indexationTier: "tier_2_noindex_follow",
    });
    translationCreateMock.mockClear();
    enqueueIndexingMock.mockReset();
    enqueueIndexingMock.mockResolvedValue({
      url: "x",
      indexnowEnqueued: true,
      googleEnqueued: false,
    });
    readConfigMock.mockReset();
    readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
    process.env.MAX_PUBLISH_PER_DAY = "30";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
  });

  it('création : un metaTitle vide s\'écrit null, pas ""', async () => {
    reviewFindMock.mockResolvedValue(revue(""));
    await lancer();
    expect(translationCreateMock).toHaveBeenCalledTimes(1);
    expect(metaTitleEcrit()).toBeNull();
  });

  it("création : un metaTitle renseigné est écrit tel quel", async () => {
    reviewFindMock.mockResolvedValue(revue("Coût d'une formation IA : le vrai budget"));
    await lancer();
    expect(metaTitleEcrit()).toBe("Coût d'une formation IA : le vrai budget");
  });

  it("garde de source : les deux écritures (création et rafraîchissement) portent `|| null`", () => {
    const src = readFileSync(join(__dirname, "..", "content-publish-worker.ts"), "utf8");
    expect(src.match(/metaTitle: metaTitle \|\| null,/g) ?? []).toHaveLength(2);
    expect(src).not.toMatch(/metaTitle: metaTitle,/);
  });
});
