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
  cgUpdateMock,
  enqueueIndexingMock,
  txJobUpdateMany,
  ficheUpdateMany,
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
    txJobUpdateMany: vi.fn(),
    ficheUpdateMany: vi.fn(),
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
      create: vi.fn().mockResolvedValue({}),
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
    contentGenJob: { update: cgUpdateMock, updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    articleTranslation: { findFirst: vi.fn().mockResolvedValue(null) },
    articleSlugHistory: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  };
  return { prisma };
});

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
};
const publiable = { verdict: "publiable", motifs: [], criteres: [{ id: "B01", statut: "ok" }] };
const ANNULATION = new Date("2026-12-02T08:00:00.000Z");

function revue(opts: {
  statutJob: string;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  statutFiche?: string;
}) {
  return {
    id: "rq-1",
    status: opts.statutFiche ?? "approved",
    reviewedBy: opts.reviewedBy ?? null,
    reviewedAt: opts.reviewedAt ?? null,
    job: {
      id: "cg-1",
      status: opts.statutJob,
      completedAt: opts.statutJob === "cancelled" ? ANNULATION : null,
      contentType: "blog_from_title",
      factCheckScore: null,
      outputJsonRaw: {
        title: "Titre",
        slug: "titre",
        body: "x",
        metaTitle: "Le coût d'une formation IA expliqué aux dirigeants",
        metaDescription:
          "Combien coûte une formation à l'IA pour une entreprise, ce qui change le prix et comment comparer les offres avant de décider pour votre équipe.",
        bodyHtml:
          "<h2>Le prix</h2><p>Le coût moyen reste modéré selon les cas.</p><h2>Les critères</h2><p>Comparer.</p><h2>La suite</h2><p>Décider.</p>",
        factCheckClaudePasse: true,
      },
      inputPayload: { title: "Titre" },
    },
  };
}

async function lancer() {
  vi.resetModules();
  vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
    appliquerPointFinalPorte: vi.fn().mockResolvedValue({ action: "publier", verdict: publiable }),
  }));
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  return (capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>)(JOB);
}

const statutsFicheEcrits = () =>
  ficheUpdateMany.mock.calls.map((c) => (c[0] as { data: { status?: string } }).data.status);

describe("publication d'un job annulé", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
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
    txJobUpdateMany.mockReset();
    txJobUpdateMany.mockResolvedValue({ count: 1 });
    ficheUpdateMany.mockReset();
    ficheUpdateMany.mockResolvedValue({ count: 1 });
    cgUpdateMock.mockClear();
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
    reviewFindMock.mockResolvedValue(revue({ statutJob: "queued" }));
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
});
