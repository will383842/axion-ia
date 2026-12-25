/**
 * Lot D — voisin hors blog (FAQ, glossaire, guide) : la publication d'un article du plan 365 est
 * maintenue et signalée. Test du vrai pipeline du worker, `chercherVoisinHorsBlog` simulé.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const h = vi.hoisted(() => {
  const captured: { fn: ((job: unknown) => Promise<void>) | null } = { fn: null };
  const modele = () =>
    new Proxy(
      {},
      {
        get: () => vi.fn().mockResolvedValue(null),
      },
    );
  return {
    captured,
    modele,
    voisinMock: vi.fn(),
    doublonMock: vi.fn(),
    reviewFind: vi.fn(),
    cgUpdateMany: vi.fn().mockResolvedValue({ count: 1 }),
    transactionMock: vi.fn(),
    logStepMock: vi.fn().mockResolvedValue(undefined),
    ARRET: "arret-test-apres-voisin",
  };
});

vi.mock("bullmq", () => {
  class DelayedError extends Error {}
  return {
    Worker: vi.fn((_n: string, fn: (job: unknown) => Promise<void>) => {
      h.captured.fn = fn;
      return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    }),
    Queue: vi.fn(() => ({ add: vi.fn().mockResolvedValue(undefined) })),
    DelayedError,
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {
      reviewQueue: { findUnique: h.reviewFind, update: vi.fn().mockResolvedValue(undefined) },
      contentGenJob: {
        updateMany: h.cgUpdateMany,
        update: vi.fn().mockResolvedValue(undefined),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      article: { count: vi.fn().mockResolvedValue(0), findFirst: vi.fn().mockResolvedValue(null) },
      $transaction: h.transactionMock,
    } as Record<string, unknown>,
    { get: (cible, nom: string) => cible[nom] ?? h.modele() },
  ),
}));

vi.mock("@/server/content-gen/plan-365/controle-doublon-io", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/plan-365/controle-doublon-io")>()),
  chercherDoublonSujet: h.doublonMock,
  chercherVoisinHorsBlog: h.voisinMock,
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: vi.fn(async (_k: string, def: unknown) =>
    _k === "policies"
      ? { publicationSansRelectureAutorisee: true, factoryAutoPublishAllBlogTypes: true }
      : def,
  ),
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: h.logStepMock,
  logStepError: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/redis", () => ({
  redis: {
    incr: vi.fn().mockResolvedValue(1),
    decr: vi.fn().mockResolvedValue(0),
    expire: vi.fn().mockResolvedValue(1),
  },
}));
vi.mock("@/server/content-gen/links/inject-deep-links", () => ({
  injectDeepArticleLinks: vi.fn(async (html: string) => html),
}));
vi.mock("@/server/content-gen/lib/category-mapper", () => ({
  resolveCategoryIdForSector: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/server/content-gen/generators/blog-from-rss", () => ({
  enrichOutputWithNewsArticleJsonLd: vi.fn().mockReturnValue({}),
}));

const JOB = {
  data: { reviewQueueId: "rq-1", promoteToTier1: false },
  id: "pub-1",
  token: "t",
  moveToDelayed: vi.fn(),
} as unknown as Job;

async function lancer(): Promise<void> {
  vi.resetModules();
  h.captured.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  mod.startPublishWorker();
  await h.captured.fn!(JOB).catch(() => undefined);
}

/** Annulations pour doublon : `updateMany({ data: { status: "cancelled" } })` sur le job. La
 * transaction simulée échoue exprès, d'où un `updateMany` « failed » du worker, hors sujet ici. */
const annulations = () =>
  h.cgUpdateMany.mock.calls.filter(
    (c) => (c[0] as { data: { status?: string } }).data.status === "cancelled",
  );

describe("content-publish-worker — voisin hors blog : signaler, ne pas annuler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    h.voisinMock.mockReset();
    h.doublonMock.mockReset().mockResolvedValue(null);
    h.cgUpdateMany.mockClear();
    h.transactionMock.mockReset().mockRejectedValue(new Error(h.ARRET));
    h.logStepMock.mockClear();
    h.reviewFind.mockReset().mockResolvedValue({
      id: "rq-1",
      status: "approved",
      reviewedBy: "will",
      job: {
        id: "cg-1",
        contentType: "blog_from_title",
        factCheckScore: null,
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        outputJsonRaw: { title: "Titre", slug: "titre", body: "x", bodyHtml: "<p>x</p>" },
        inputPayload: { title: "Titre", plan365: { id: "E01", n: 1 } },
      },
    });
  });

  it("voisin signalé : le pipeline atteint la transaction, aucun job annulé, alerte journalisée", async () => {
    h.voisinMock.mockResolvedValue({
      code: "doublon_publie",
      regle: "titre_identique",
      detail: "FAQ voisine",
      avec: { source: "publie", genre: "faq" },
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await lancer();
    expect(h.doublonMock).toHaveBeenCalledWith(expect.objectContaining({ horsBlog: "signaler" }));
    expect(h.voisinMock).toHaveBeenCalledTimes(1);
    expect(h.transactionMock).toHaveBeenCalledTimes(1);
    expect(annulations()).toEqual([]);
    expect(h.logStepMock).toHaveBeenCalledWith(
      "cg-1",
      "validation",
      expect.stringContaining("Alerte doublon"),
      expect.objectContaining({ alerte: true }),
    );
  });

  it("sans voisin : même chemin, la transaction est atteinte", async () => {
    h.voisinMock.mockResolvedValue(null);
    await lancer();
    expect(h.transactionMock).toHaveBeenCalledTimes(1);
    expect(annulations()).toEqual([]);
  });
});
