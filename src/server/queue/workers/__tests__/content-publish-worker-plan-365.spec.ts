/**
 * Garde « aucun article sans validation humaine » au worker de publication (décision de Will,
 * 2026-12-05). Remplace les tests de la garde plan 365 (§ 8.3, tests 27-28) et ceux de la publication
 * automatique du plan 365 : la garde est désormais SANS EXCEPTION — ni la politique « sans
 * relecture », ni le drapeau du plan 365, ni la vérification des faits, ni la porte qualité ne
 * dispensent d'un valideur humain réel (compte admin actif).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const {
  articleCountMock,
  reviewFindMock,
  readConfigMock,
  logStepMock,
  logStepErrorMock,
  sendTelegramMock,
  captureWorkerErrorMock,
  workerCtorMock,
  queueCtorMock,
  capturedProcessor,
  redisIncrMock,
  redisDecrMock,
  redisExpireMock,
  cgUpdateMock,
  rqUpdateMock,
  adminFindMock,
  txMock,
  porteMock,
} = vi.hoisted(() => {
  const captured: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };
  return {
    articleCountMock: vi.fn(),
    reviewFindMock: vi.fn(),
    readConfigMock: vi.fn().mockResolvedValue({ active: false }),
    logStepMock: vi.fn().mockResolvedValue(undefined),
    logStepErrorMock: vi.fn().mockResolvedValue(undefined),
    sendTelegramMock: vi.fn().mockResolvedValue(undefined),
    captureWorkerErrorMock: vi.fn(),
    workerCtorMock: vi.fn((_name: string, fn: (job: Job) => Promise<void>) => {
      captured.fn = fn;
      return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    }),
    queueCtorMock: vi.fn(() => ({ add: vi.fn().mockResolvedValue(undefined) })),
    capturedProcessor: captured,
    redisIncrMock: vi.fn().mockResolvedValue(1),
    redisDecrMock: vi.fn().mockResolvedValue(0),
    redisExpireMock: vi.fn().mockResolvedValue(1),
    cgUpdateMock: vi.fn().mockResolvedValue(undefined),
    rqUpdateMock: vi.fn().mockResolvedValue(undefined),
    adminFindMock: vi.fn(),
    txMock: vi.fn(),
    porteMock: vi.fn(),
  };
});

// Fix 2026-08-15 (D3) — le worker importe désormais DelayedError de bullmq :
// le mock doit l'exposer (classe fidèle : name + message par défaut, comme
// bullmq/dist/esm/classes/errors/delayed-error.js). Déclarée via vi.hoisted
// pour être visible depuis la factory vi.mock (hoistée en tête de fichier).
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
  Queue: queueCtorMock,
  DelayedError: MockDelayedError,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { count: articleCountMock, findFirst: vi.fn().mockResolvedValue(null) },
    reviewQueue: { findUnique: reviewFindMock, update: rqUpdateMock },
    contentGenJob: { update: cgUpdateMock },
    adminUser: { findUnique: adminFindMock },
    reviewQueue2: {},
    $transaction: txMock,
  },
}));

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
}));

vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: logStepMock,
  logStepError: logStepErrorMock,
}));

vi.mock("@/lib/telegram", () => ({
  sendTelegram: sendTelegramMock,
}));

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: captureWorkerErrorMock,
}));

// Fix 2026-08-15 (D6) — le worker lit désormais les booléens du résultat.
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForTier1: vi
    .fn()
    .mockResolvedValue({ url: "x", indexnowEnqueued: true, googleEnqueued: false }),
}));

// Fix 2026-08-15 (D1) — revalidateContent retourne désormais { ok, reason }.
vi.mock("@/server/content-gen/shared/revalidate-content", () => ({
  revalidateContent: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("@/server/content-gen/generators/blog-from-rss", () => ({
  enrichOutputWithNewsArticleJsonLd: vi.fn().mockReturnValue({}),
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    incr: redisIncrMock,
    decr: redisDecrMock,
    expire: redisExpireMock,
  },
}));

// ─── Helpers ─────────────────────────────────────────────────────────────────

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean };

async function getProcessor(): Promise<(job: Job<PublishJobData>) => Promise<void>> {
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  return capturedProcessor.fn as unknown as (job: Job<PublishJobData>) => Promise<void>;
}

const JOB = {
  data: { reviewQueueId: "rq-1", promoteToTier1: false },
  id: "pub-1",
  token: "t",
  moveToDelayed: vi.fn(),
} as unknown as Job<PublishJobData>;

const POLITIQUE_LIBRE = {
  publicationSansRelectureAutorisee: true,
  factoryAutoPublishAllBlogTypes: true,
  newsAutoPublish: true,
};

const VALIDEUR = "0b9f2d6e-3c4a-4f1b-9a52-7d1e8c3a4b60";

function review(reviewedBy: string | null, plan = true) {
  return {
    id: "rq-1",
    status: "approved",
    reviewedBy,
    reviewedAt: new Date("2026-12-02T08:30:00.000Z"),
    job: {
      id: "cg-1",
      completedAt: new Date("2026-12-02T08:00:00.000Z"),
      contentType: "blog_from_title",
      factCheckScore: null,
      outputJsonRaw: {
        title: "Titre",
        slug: "titre",
        body: "x",
        bodyHtml: "<p>Le coût moyen est de 40 % en 2025.</p>",
        factCheckClaudePasse: true,
      },
      inputPayload: plan ? { title: "Titre", plan365: { id: "E01", n: 1 } } : { title: "Titre" },
    },
  };
}

const codes = () =>
  cgUpdateMock.mock.calls.map(
    (c) => (c[0] as { data: { errorMessage?: string } }).data.errorMessage,
  );

const ENV_AUTO: Record<string, string> = {
  CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
  CONTENT_PORTE_QUALITE: "true",
};
const publiable = { verdict: "publiable", motifs: [], criteres: [{ id: "B01", statut: "ok" }] };

describe("content-publish-worker — garde « validation humaine »", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z")); // 10h Paris, dans la fenêtre
    reviewFindMock.mockReset();
    cgUpdateMock.mockClear();
    rqUpdateMock.mockClear();
    adminFindMock.mockReset();
    txMock.mockReset();
    porteMock.mockReset();
    porteMock.mockResolvedValue({ action: "publier", verdict: publiable });
    readConfigMock.mockReset();
    // Réglages au MAXIMUM permissif : ils ne doivent plus rien ouvrir.
    readConfigMock.mockImplementation(async (key: string, def: unknown) =>
      key === "policies" ? POLITIQUE_LIBRE : def,
    );
    redisIncrMock.mockResolvedValue(1);
    process.env.MAX_PUBLISH_PER_DAY = "30";
    Object.assign(process.env, ENV_AUTO);
    vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
      appliquerPointFinalPorte: porteMock,
    }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    for (const k of Object.keys(ENV_AUTO)) delete process.env[k];
  });

  async function lancer() {
    await (await getProcessor())(JOB).catch(() => undefined);
  }
  const refuse = () => {
    expect(codes()).toEqual(["validation_humaine_absente"]);
    expect(rqUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rq-1" },
        data: expect.objectContaining({ status: "pending", reviewedBy: null }),
      }),
    );
    // Rien n'est inséré, rien n'est même évalué après la garde.
    expect(txMock).not.toHaveBeenCalled();
    expect(porteMock).not.toHaveBeenCalled();
  };

  it("plan 365 sans reviewedBy, tout allumé (politique libre, drapeau, faits, porte « publier ») → relecture, rien d'inséré", async () => {
    reviewFindMock.mockResolvedValue(review(null));
    await lancer();
    refuse();
  });

  it("autre origine que le plan 365, politique libre, sans reviewedBy → relecture", async () => {
    reviewFindMock.mockResolvedValue(review(null, false));
    await lancer();
    refuse();
  });

  it.each([
    "",
    "   ",
    "auto",
    "system",
    "plan365",
    "cron",
    "llm-generator:x@1.0",
    "will",
    "user_1",
  ])("reviewedBy %j n'est pas un valideur réel → relecture", async (nom) => {
    reviewFindMock.mockResolvedValue(review(nom));
    await lancer();
    refuse();
    expect(adminFindMock).not.toHaveBeenCalled();
  });

  it("identifiant bien formé mais compte introuvable → relecture", async () => {
    reviewFindMock.mockResolvedValue(review(VALIDEUR));
    adminFindMock.mockResolvedValue(null);
    await lancer();
    refuse();
  });

  it("approbation ANTÉRIEURE à la dernière version du contenu (régénéré après le clic) → relecture", async () => {
    const r = review(VALIDEUR);
    r.job.completedAt = new Date("2026-12-02T08:45:00.000Z"); // régénéré après l'approbation (08:30)
    reviewFindMock.mockResolvedValue(r);
    adminFindMock.mockResolvedValue({ status: "active", role: "admin" });
    await lancer();
    refuse();
  });

  it("fiche approuvée sans date d'approbation → relecture", async () => {
    const r = review(VALIDEUR) as { reviewedAt: Date | null };
    r.reviewedAt = null;
    reviewFindMock.mockResolvedValue(r);
    adminFindMock.mockResolvedValue({ status: "active", role: "admin" });
    await lancer();
    refuse();
  });

  it("compte suspendu → relecture", async () => {
    reviewFindMock.mockResolvedValue(review(VALIDEUR));
    adminFindMock.mockResolvedValue({ status: "suspended", role: "admin" });
    await lancer();
    refuse();
  });

  it("compte « lecteur » (sans droit d'éditer) → relecture", async () => {
    reviewFindMock.mockResolvedValue(review(VALIDEUR));
    adminFindMock.mockResolvedValue({ status: "active", role: "reader" });
    await lancer();
    refuse();
  });

  it.each(["super_admin", "admin", "editor"])(
    "valideur réel et actif (%s) → la garde laisse passer",
    async (role) => {
      reviewFindMock.mockResolvedValue(review(VALIDEUR));
      adminFindMock.mockResolvedValue({ status: "active", role });
      await lancer(); // le reste du pipeline n'est pas simulé : il peut lever, ce n'est pas le sujet
      expect(codes()).not.toContain("validation_humaine_absente");
      expect(adminFindMock).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: VALIDEUR } }),
      );
    },
  );
});
