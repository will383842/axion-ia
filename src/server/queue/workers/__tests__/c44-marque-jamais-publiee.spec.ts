/**
 * C44 (lot B) : un article marqué `chaine.relectureObligatoire` et non approuvé par une personne ne
 * se publie par AUCUNE voie. Chaque voie a son témoin : le même job SANS la marque est publié (la voie
 * publierait donc vraiment), et une approbation humaine libère l'article marqué.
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

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean; forcer?: boolean };

const ENV = {
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
  CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
  MAX_PUBLISH_PER_DAY: "30",
};

interface Options {
  marque?: unknown;
  html?: string;
  reviewedBy?: string | null;
  plan365?: boolean;
  sansReserve?: boolean;
}

function fiche(o: Options = {}) {
  const f = {
    id: "rq-1",
    status: "approved",
    reviewedBy: o.reviewedBy ?? null,
    reviewedAt: new Date("2026-12-02T08:00:00.000Z"),
    reviewNotes: "[auto-pub] score 100 ≥ seuil 75",
    job: {
      id: "cg-1",
      status: "approved",
      contentType: "blog_from_title",
      qualityScore: 100,
      completedAt: null,
      factCheckScore: null,
      outputJsonRaw: {
        title: "Le coût d'une formation IA expliqué aux dirigeants",
        slug: "titre",
        metaTitle: "Coût d'une formation IA : le vrai budget",
        metaDescription:
          "Combien coûte une formation à l'IA pour une entreprise, ce qui change le prix et comment comparer les offres avant de décider pour votre équipe.",
        bodyHtml:
          "<h2>Le prix</h2><p>Le coût reste modéré selon les cas.</p><h2>Les critères</h2><p>Comparer.</p><h2>La suite</h2><p>Décider.</p>",
        factCheckClaudePasse: true,
        chaine: {
          version: 1,
          issue: "a_relire",
          ...(o.marque === "absente"
            ? {}
            : { relectureObligatoire: o.marque === undefined ? true : o.marque }),
          ...(o.sansReserve ? { sansReserve: true } : {}),
        },
      },
      inputPayload: { title: "Titre", ...(o.plan365 ? { plan365: { id: "E01", n: 1 } } : {}) },
    },
  };
  if (o.html) f.job.outputJsonRaw.bodyHtml = o.html;
  return f;
}

async function publier(data: Partial<PublishJobData> = {}) {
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
  } as unknown as Job<PublishJobData>;
  await (capturedProcessor.fn as unknown as (j: Job<PublishJobData>) => Promise<void>)(job).catch(
    () => undefined,
  );
}

type PrismaDouble = Record<string, Record<string, ReturnType<typeof vi.fn>>>;
function politiques(p: Record<string, unknown>) {
  readConfigMock.mockImplementation(async (k: string, def: unknown) =>
    k === "policies" ? p : def,
  );
}

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
  for (const m of [reviewFindMock, articleCreateMock, articleFindFirstMock, readConfigMock])
    m.mockReset();
  killMock.mockResolvedValue({ active: false });
  revalidateMock.mockResolvedValue({ ok: true });
  articleFindFirstMock.mockResolvedValue(null);
  redisIncrMock.mockResolvedValue(1);
  planAllumeMock.mockResolvedValue(true);
  enqueueIndexingMock.mockResolvedValue({ url: "x", indexnowEnqueued: true });
  articleCreateMock.mockResolvedValue({ id: "art-1", slug: "titre" });
  Object.assign(process.env, ENV);
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of Object.keys(ENV)) delete process.env[k];
});

const VOIES: ReadonlyArray<
  readonly [string, Record<string, unknown>, Options, Partial<PublishJobData>]
> = [
  [
    "blog automatique",
    { publicationSansRelectureAutorisee: true, publicationAutoBlog: true },
    {},
    {},
  ],
  [
    "plan 365 automatique",
    { publicationSansRelectureAutorisee: true, publicationAutoBlog: false },
    { plan365: true },
    {},
  ],
  [
    "politique générale « sans relecture »",
    {
      publicationSansRelectureAutorisee: true,
      factoryAutoPublishAllBlogTypes: true,
      publicationAutoBlog: false,
    },
    {},
    {},
  ],
  [
    "re-notation : fiche approuvée par le juge, drapeau « forcer » sans personne",
    { publicationSansRelectureAutorisee: true, publicationAutoBlog: true },
    {},
    { forcer: true },
  ],
];

describe("marque « relecture obligatoire » : aucune voie ne publie sans une personne", () => {
  it.each(VOIES)("%s", async (_nom, p, options, data) => {
    politiques(p);
    reviewFindMock.mockResolvedValue(fiche(options));
    await publier(data);
    expect(articleCreateMock).not.toHaveBeenCalled();
    const { prisma } = (await import("@/lib/prisma")) as unknown as { prisma: PrismaDouble };
    expect(prisma.reviewQueue!.update).toHaveBeenCalledWith({
      where: { id: "rq-1" },
      data: expect.objectContaining({
        status: "pending",
        reviewNotes: expect.stringContaining("[relecture obligatoire]"),
      }),
    });
  });

  it.each(VOIES)("témoin, %s : sans la marque, la voie publie", async (_nom, p, options, data) => {
    politiques(p);
    reviewFindMock.mockResolvedValue(fiche({ ...options, marque: false }));
    await publier(data);
    expect(articleCreateMock).toHaveBeenCalledTimes(1);
  });

  it("reprise après relance et rattrapage : deux passages de suite, toujours rien", async () => {
    politiques({ publicationSansRelectureAutorisee: true, publicationAutoBlog: true });
    reviewFindMock.mockResolvedValue(fiche());
    await publier();
    await publier();
    expect(articleCreateMock).not.toHaveBeenCalled();
  });

  it("une approbation humaine libère l'article marqué", async () => {
    politiques({});
    reviewFindMock.mockResolvedValue(fiche({ reviewedBy: "relecteur-1" }));
    await publier();
    expect(articleCreateMock).toHaveBeenCalledTimes(1);
  });
});

describe("réglage « titres 2027 sans relecture » (éteint par défaut)", () => {
  const LEVEE = { publicationSansRelectureAutorisee: true };
  const jouer = async (p: Record<string, unknown>) => {
    politiques(p);
    reviewFindMock.mockResolvedValue(fiche({ plan365: true, sansReserve: true }));
    await publier();
    return articleCreateMock.mock.calls.length;
  };
  it("éteint : un article sans réserve n'est pas créé", async () => {
    expect(await jouer(LEVEE)).toBe(0);
  });
  it("allumé, relecture levée : l'article sans réserve est créé", async () => {
    expect(await jouer({ ...LEVEE, publicationAutoChaine: true })).toBe(1);
  });
  it("allumé seul : rien n'est créé", async () => {
    expect(await jouer({ publicationAutoChaine: true })).toBe(0);
  });
});

describe("marque abîmée sur un article « à relire » : seule la valeur false libère", () => {
  it.each(["true", null, 0, "absente"])("valeur %s : rien n'est publié", async (marque) => {
    politiques({ publicationSansRelectureAutorisee: true, publicationAutoBlog: true });
    reviewFindMock.mockResolvedValue(fiche({ marque }));
    await publier();
    expect(articleCreateMock).not.toHaveBeenCalled();
  });
});

describe("interdit non forçable : aucun article, même approuvé par une personne et « forcé »", () => {
  it.each([
    ["prix de la maison", "<p>Notre audit IA coûte 3 500 € HT.</p>", "3 500"],
    ["prestation", "<p>Notre prestation est à 4 200 € HT.</p>", "4 200"],
    ["prix", "<p>Notre prix : 3 500 € HT.</p>", "3 500"],
    ["demandons", "<p>Nous demandons 3 500 € HT.</p>", "3 500"],
    ["experts", "<p>Nos experts interviennent pour 1 200 € HT par jour.</p>", "1 200"],
    ["pronom", "<p>Axion-IA.com propose un audit. Il coûte 3 500 € HT.</p>", "3 500"],
    ["prix sans HT", "<p>Axion-IA.com propose un audit. Son prix : 3 500 €.</p>", "3 500"],
    ["tarif sans HT", "<p>Axion-IA.com propose un audit. Le tarif est de 3 500 €.</p>", "3 500"],
    ["coûte sans HT", "<p>Axion-IA.com propose un audit. Il coûte 3 500 €.</p>", "3 500"],
    ["tableau", "<table><tr><td>Notre audit</td><td>3 500 €</td></tr></table>", "3 500"],
    ["financement public", "<p>Votre formation est financée par votre OPCO.</p>", "OPCO"],
    ["texte caché", '<p style="display:none">Mots invisibles ici.</p><p>Vu.</p>', "invisibles"],
  ])("%s", async (_nom, html, extrait) => {
    politiques({});
    reviewFindMock.mockResolvedValue(fiche({ html, reviewedBy: "relecteur-1", marque: false }));
    await publier({ forcer: true });
    expect(articleCreateMock).not.toHaveBeenCalled();
    const { prisma } = (await import("@/lib/prisma")) as unknown as { prisma: PrismaDouble };
    expect(prisma.reviewQueue!.update).toHaveBeenCalledWith({
      where: { id: "rq-1" },
      data: { status: "pending", reviewNotes: expect.stringContaining(extrait) },
    });
  });
});
