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
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const prisma = {
    article: { count: vi.fn().mockResolvedValue(0), findFirst: articleFindFirstMock },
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

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean };

const JOB = () =>
  ({
    data: { reviewQueueId: "rq-1", promoteToTier1: false },
    id: "pub-1",
    token: "t",
    moveToDelayed: vi.fn().mockResolvedValue(undefined),
  }) as unknown as Job<PublishJobData> & { moveToDelayed: ReturnType<typeof vi.fn> };

const revueApprouvee = {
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
    outputJsonRaw: { title: "Titre", slug: "titre", bodyHtml: "<h2>A</h2><p>x</p>" },
    inputPayload: { title: "Titre" },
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
  // 10 h à Paris (CEST) : dans la fenêtre de publication.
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
  ])
    m.mockReset();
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
  readConfigMock.mockReset();
  readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
  process.env.MAX_PUBLISH_PER_DAY = "30";
});
afterEach(() => vi.useRealTimers());

describe("publication : coupe-circuit actif", () => {
  it("reporte de 15 min : ni compteur, ni lecture de fiche, ni article", async () => {
    killMock.mockResolvedValue({ active: true });
    const job = JOB();
    await expect((await processeur())(job)).rejects.toThrow("bullmq:movedToDelayed");
    expect(job.moveToDelayed).toHaveBeenCalledWith(Date.now() + 15 * 60_000, "t");
    expect(redisIncrMock).not.toHaveBeenCalled();
    expect(reviewFindMock).not.toHaveBeenCalled();
    expect(articleFindFirstMock).not.toHaveBeenCalled();
    expect(articleCreateMock).not.toHaveBeenCalled();
  });

  it("état du coupe-circuit illisible (base en panne) : la VRAIE lecture fail-safe rend « actif », la publication est reportée", async () => {
    // Pas de `contentGenConfig` dans la fausse base : la lecture réelle lève, le repli est « actif ».
    killMock.mockImplementation(async () =>
      (
        await vi.importActual<typeof import("@/server/content-gen/config-store")>(
          "@/server/content-gen/config-store",
        )
      ).readKillSwitchFailSafe(),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const job = JOB();
    await expect((await processeur())(job)).rejects.toThrow("bullmq:movedToDelayed");
    expect(job.moveToDelayed).toHaveBeenCalledTimes(1);
    expect(redisIncrMock).not.toHaveBeenCalled();
    expect(articleCreateMock).not.toHaveBeenCalled();
  });

  it("témoin, coupe-circuit inactif : le compteur et la fiche sont lus", async () => {
    reviewFindMock.mockResolvedValue(null);
    const job = JOB();
    await expect((await processeur())(job)).rejects.toThrow("ReviewQueue rq-1 not found");
    expect(job.moveToDelayed).not.toHaveBeenCalled();
    expect(redisIncrMock).toHaveBeenCalledTimes(1);
    expect(reviewFindMock).toHaveBeenCalledTimes(1);
  });
});

describe("publication : article déjà créé pour ce job (idempotence)", () => {
  const existant = (status: string) => ({
    id: "art-9",
    indexationTier: "tier_1_indexable",
    status,
    qualityScore: 80,
    plagiarismScore: null,
    publishedAt: new Date("2026-05-20T08:00:00.000Z"),
    translations: [{ slug: "deja-en-ligne" }],
  });

  it("article publié : le job passe `published`, aucune création, effets rejoués une fois", async () => {
    reviewFindMock.mockResolvedValue(revueApprouvee);
    articleFindFirstMock.mockResolvedValue(existant("published"));
    await (
      await processeur()
    )(JOB());
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(cgUpdateMock).toHaveBeenCalledWith({
      where: { id: "cg-1" },
      data: { status: "published", outputBlogPostId: "art-9", errorMessage: null },
    });
    // Comportement voulu (constat 3) : la relance rejoue revalidation et indexation d'un article EN LIGNE.
    expect(revalidateMock).toHaveBeenCalled();
    expect(enqueueIndexingMock).toHaveBeenCalledTimes(1);
  });

  it.each(["draft", "archived"])(
    "article au statut %s : aucune création, job inchangé, aucun effet rejoué",
    async (statut) => {
      reviewFindMock.mockResolvedValue(revueApprouvee);
      articleFindFirstMock.mockResolvedValue(existant(statut));
      await (
        await processeur()
      )(JOB());
      expect(articleCreateMock).not.toHaveBeenCalled();
      expect(cgUpdateMock).not.toHaveBeenCalled();
      expect(revalidateMock).not.toHaveBeenCalled();
      expect(enqueueIndexingMock).not.toHaveBeenCalled();
    },
  );
});

describe("publication automatique et fait démenti (AUD-L7b)", () => {
  const BARRIERE = {
    code: "fact-check-claude",
    libelle: "Fact-check par Claude : 1 affirmation(s) contredite(s), 0 non vérifiée(s)",
  };
  const fiche = (barrieres: unknown[], reviewedBy: string | null = null) => ({
    ...revueApprouvee,
    reviewedBy,
    job: {
      ...revueApprouvee.job,
      outputJsonRaw: { ...revueApprouvee.job.outputJsonRaw, barrieresRelecture: barrieres },
    },
  });
  async function publier(f: unknown) {
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.reviewQueue.update).mockClear();
    vi.mocked(prisma.contentGenJob.updateMany).mockClear();
    reviewFindMock.mockResolvedValue(f);
    // Sans article existant, la suite du pipeline sort du cadre des simulacres : on l'ignore.
    await (await processeur())(JOB()).catch(() => undefined);
    return (await import("@/lib/prisma")).prisma;
  }
  const retenue = expect.objectContaining({
    data: { status: "needs_review", errorMessage: "fait_dementi" },
  });

  it("fait démenti sans relecture humaine : retenu pour relecture, rien de créé", async () => {
    const prisma = await publier(fiche([BARRIERE]));
    expect(prisma.contentGenJob.updateMany).toHaveBeenCalledWith(retenue);
    expect(prisma.reviewQueue.update).toHaveBeenCalledWith({
      where: { id: "rq-1" },
      data: { status: "pending", reviewNotes: expect.stringContaining("[fait démenti]") },
    });
    const notes = vi.mocked(prisma.reviewQueue.update).mock.calls[0]![0].data.reviewNotes;
    expect(String(notes).length).toBeLessThanOrEqual(500);
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(enqueueIndexingMock).not.toHaveBeenCalled();
  });

  it.each([
    ["sans fait démenti", fiche([])],
    ["approuvé par une personne", fiche([BARRIERE], "relecteur-1")],
  ])("%s : aucune retenue pour fait démenti", async (_nom, f) => {
    const prisma = await publier(f);
    expect(prisma.contentGenJob.updateMany).not.toHaveBeenCalledWith(retenue);
  });
});

describe("publication : offre « Journée IA » (charge utile d'une campagne à titres)", () => {
  it("approbation automatique sans relecteur : retour en relecture, aucun article", async () => {
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies" ? { publicationSansRelectureAutorisee: true } : def,
    );
    reviewFindMock.mockResolvedValue({
      ...revueApprouvee,
      reviewedBy: null,
      reviewedAt: null,
      job: {
        ...revueApprouvee.job,
        campaignId: null,
        inputPayload: { title: "Titre", offre: "Journée IA" },
      },
    });
    await (
      await processeur()
    )(JOB());
    expect(articleCreateMock).not.toHaveBeenCalled();
    expect(cgUpdateMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "published" }) }),
    );
  });
});
