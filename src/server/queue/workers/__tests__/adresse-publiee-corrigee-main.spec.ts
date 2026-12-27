/**
 * B1 : l'adresse passée à `articleTranslation.create` est celle qu'une personne a corrigée, même si
 * le job porte un mot-clé ; sans correction, elle ne change pas ; interdite, elle ne part jamais.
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
  planAllumeMock,
  traductionCreateMock,
  traductionUpdateMock,
  adressesPrises,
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
    planAllumeMock: vi.fn(),
    traductionCreateMock: vi.fn(),
    traductionUpdateMock: vi.fn(),
    adressesPrises: [] as string[],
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
      update: traductionUpdateMock,
      create: traductionCreateMock,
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
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    contentGenJob: { update: cgUpdateMock, updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    articleTranslation: {
      findFirst: vi.fn(async (a: { where: { slug?: string; articleId?: string } }) => {
        if (a.where.articleId) return { id: "tr-1", slug: "adresse-en-ligne", body: "<p>A.</p>" };
        return a.where.slug && adressesPrises.includes(a.where.slug) ? { id: "tr-9" } : null;
      }),
    },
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
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
  readContentGenConfigStricte: async (k: string, def: unknown) => {
    const v = await readConfigMock(k, def);
    return { lecture: "ok", valeur: v, ligneAbsente: v === def };
  },
}));
vi.mock("@/server/content-gen/plan-365/plan-365-io", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/plan-365/plan-365-io")>()),
  planAllumePourPublicationIo: planAllumeMock,
}));
vi.mock("@/server/content-gen/porte-qualite-point-final-io", () => ({
  appliquerPointFinalPorte: vi.fn(async () => ({
    action: "publier",
    verdict: {
      verdict: "publiable",
      note: 100,
      seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
      motifs: [],
      criteres: [{ id: "B01", statut: "ok" }],
    },
  })),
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

import { corrigerPassage } from "@/server/content-gen/publication/corriger-passage";

const MOT_CLE = "Quelle formation IA éligible au CPF choisir ?";
const ADRESSE_MOT_CLE = "quelle-formation-ia-eligible-cpf-choisir";

const sortieJob = (plus: Record<string, unknown> = {}) => ({
  title: "Bien choisir une formation IA pour son équipe",
  slug: "formation-ia-en-entreprise",
  metaTitle: "Choisir une formation IA pour son équipe",
  metaDescription: "Comment choisir une formation à l'IA adaptée à votre équipe et à vos métiers.",
  bodyHtml: "<h2>Les critères</h2><p>Comparer.</p><h2>La suite</h2><p>Décider.</p>",
  factCheckClaudePasse: true,
  ...plus,
});

function publierJob(
  sortie: Record<string, unknown>,
  inputPayload: Record<string, unknown>,
  data: { forcer?: boolean } = {},
) {
  reviewFindMock.mockResolvedValue({
    id: "rq-1",
    status: "approved",
    reviewedBy: "relecteur-1",
    reviewedAt: new Date("2026-12-02T08:00:00.000Z"),
    reviewNotes: null,
    job: {
      id: "cg-1",
      status: "approved",
      contentType: "blog_from_title",
      qualityScore: 100,
      completedAt: null,
      factCheckScore: null,
      outputJsonRaw: sortie,
      inputPayload,
    },
  });
  return executer(data);
}

async function executer(data: { forcer?: boolean }) {
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  const job = {
    data: { reviewQueueId: "rq-1", promoteToTier1: true, ...data },
    id: "pub-1",
    token: "t",
    moveToDelayed: vi.fn(),
  } as unknown as Job;
  await capturedProcessor.fn!(job).catch(() => undefined);
}

const adressePubliee = () =>
  (traductionCreateMock.mock.calls[0]?.[0] as { data: { slug: string } } | undefined)?.data.slug;

type Double = Record<string, Record<string, ReturnType<typeof vi.fn>>>;
const base = async () => ((await import("@/lib/prisma")) as unknown as { prisma: Double }).prisma;

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
  for (const m of [articleCreateMock, traductionCreateMock, traductionUpdateMock]) m.mockReset();
  adressesPrises.length = 0;
  readConfigMock.mockImplementation(async (k: string, def: unknown) =>
    k === "policies" ? {} : def,
  );
  killMock.mockResolvedValue({ active: false });
  revalidateMock.mockResolvedValue({ ok: true });
  articleFindFirstMock.mockResolvedValue(null);
  redisIncrMock.mockResolvedValue(1);
  planAllumeMock.mockResolvedValue(true);
  enqueueIndexingMock.mockResolvedValue({ url: "x", indexnowEnqueued: true });
  articleCreateMock.mockResolvedValue({ id: "art-1", slug: "x" });
});
afterEach(() => vi.useRealTimers());

function corrigerAdresse(sortie: Record<string, unknown>, ancien: string, nouveau: string) {
  const r = corrigerPassage(sortie, ancien, nouveau, "slug", {}, ancien);
  if (!r.ok) throw new Error(r.message);
  return r.sortie;
}

describe("adresse réellement publiée", () => {
  it("corrigée à la main : elle l'emporte sur le mot-clé du job", async () => {
    const sortie = corrigerAdresse(sortieJob(), ADRESSE_MOT_CLE, "Choisir sa formation IA");
    await publierJob(sortie, { primaryKeyword: MOT_CLE });
    expect(adressePubliee()).toBe("choisir-sa-formation-ia");
  });

  it("sans correction : toujours celle du mot-clé", async () => {
    await publierJob(sortieJob(), { primaryKeyword: "Quelle formation IA choisir ?" });
    expect(adressePubliee()).toBe("quelle-formation-ia-choisir");
  });

  it("sans correction ni mot-clé : toujours celle de la sortie", async () => {
    await publierJob(sortieJob(), {});
    expect(adressePubliee()).toBe("formation-ia-en-entreprise");
  });

  it.each([{}, { forcer: true }])(
    "interdite et venue du mot-clé : rien n'est publié, retour à relire (%o)",
    async (data) => {
      await publierJob(sortieJob(), { primaryKeyword: MOT_CLE }, data);
      expect(articleCreateMock).not.toHaveBeenCalled();
      const prisma = await base();
      expect(prisma.reviewQueue!.update).toHaveBeenCalledWith({
        where: { id: "rq-1" },
        data: { status: "pending", reviewNotes: expect.stringContaining(ADRESSE_MOT_CLE) },
      });
      expect(prisma.contentGenJob!.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: "needs_review", errorMessage: "interdit_non_forcable" },
        }),
      );
    },
  );

  it("corrigée à la main mais prise : jamais l'adresse du mot-clé à la place", async () => {
    adressesPrises.push("choisir-sa-formation-ia");
    const sortie = corrigerAdresse(sortieJob(), ADRESSE_MOT_CLE, "Choisir sa formation IA");
    await publierJob(sortie, { primaryKeyword: MOT_CLE });
    expect(articleCreateMock).not.toHaveBeenCalled();
  });
});
