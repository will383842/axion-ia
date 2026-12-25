// @vitest-environment node
/**
 * Audit pages 2026-12 (M11) — le worker `content-indexnow` appelle `signalerAuxMoteurs` en mode
 * `toujours` : Microsoft répond 403 à IndexNow depuis le 11/08 et Yandex accepte, donc le mode
 * `repli` (Bing seulement si IndexNow échoue partout) n'envoyait JAMAIS rien à Bing. Les articles
 * partent à l'API Bing directe à chaque ping (volume : quelques URL par publication).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  processeur: null as null | ((job: { data: unknown }) => Promise<void>),
  signaler: vi.fn(),
  hget: vi.fn(async (): Promise<string | null> => null),
  hset: vi.fn(),
  hdel: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(_q: string, p: (job: { data: unknown }) => Promise<void>) {
      hoisted.processeur = p;
    }
    on() {
      return this;
    }
  },
}));
vi.mock("@/lib/indexnow", () => ({ signalerAuxMoteurs: hoisted.signaler }));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: vi.fn(async () => ({ active: false })),
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    incr: vi.fn(async () => 1),
    expire: vi.fn(),
    del: vi.fn(),
    hget: hoisted.hget,
    hset: hoisted.hset,
    hdel: hoisted.hdel,
  },
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertIndexNowFailStreak: vi.fn(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

describe("content-indexnow-worker : Bing direct", () => {
  let startIndexNowWorker: typeof import("../content-indexnow-worker").startIndexNowWorker;

  // L'import froid du worker dépasse le délai par défaut de 5 s sur le runner de CI.
  beforeAll(async () => {
    process.env["REDIS_URL"] = "redis://localhost:6379";
    process.env["INDEXNOW_KEY"] = "k".repeat(32);
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
    ({ startIndexNowWorker } = await import("../content-indexnow-worker"));
  }, 60_000);

  beforeEach(() => {
    hoisted.signaler.mockReset();
    hoisted.signaler.mockResolvedValue({
      indexnow: { accepted: "https://yandex.com/indexnow", attempts: [] },
      bing: null,
    });
    process.env["REDIS_URL"] = "redis://localhost:6379";
    process.env["INDEXNOW_KEY"] = "k".repeat(32);
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("appelle signalerAuxMoteurs avec bing: « toujours » même si Yandex accepte", async () => {
    startIndexNowWorker();
    expect(hoisted.processeur).toBeTypeOf("function");
    await hoisted.processeur!({
      data: { urls: ["https://axion-ia.com/fr/blog/x"], origin: "content-gen" },
    });
    expect(hoisted.signaler).toHaveBeenCalledTimes(1);
    expect(hoisted.signaler.mock.calls[0]![4]).toMatchObject({ bing: "toujours" });
    // Qui a demandé l'envoi : lu par le compteur d'envois Bing.
    expect(hoisted.signaler.mock.calls[0]![3]).toBe("content-indexnow:content-gen");
  }, 60_000);

  const archivee = "https://axion-ia.com/fr/actualites/x";
  const suivie = (bing: number | null, indexnow: number | null) =>
    hoisted.hget.mockResolvedValueOnce(
      JSON.stringify({ id: "a", slug: "x", depuis: 1, bing, indexnow }),
    );
  const refusQuota = {
    configured: true,
    submitted: 0,
    failed: 1,
    echecs: [{ statut: 400, detail: "You have exceeded your daily url submission quota : 100" }],
  };

  it("une publication ne lit ni n'écrit le rattrapage", async () => {
    hoisted.hget.mockClear();
    startIndexNowWorker();
    await hoisted.processeur!({ data: { urls: [archivee], origin: "content-gen" } });
    expect(hoisted.hget).not.toHaveBeenCalled();
    expect(hoisted.hset).not.toHaveBeenCalled();
  });

  it("Yandex accepte, Bing est à quota nul : Bing reste à faire, sans échec compté", async () => {
    suivie(0, 0);
    hoisted.signaler.mockResolvedValue({
      indexnow: { accepted: "https://yandex.com/indexnow", attempts: [] },
      bing: refusQuota,
    });
    startIndexNowWorker();
    await hoisted.processeur!({ data: { urls: [archivee], origin: "cron" } });
    expect(JSON.parse(hoisted.hset.mock.calls.at(-1)![2])).toMatchObject({
      bing: 0,
      indexnow: null,
    });
  });

  it("il ne reste que Bing : IndexNow n'est pas rappelé, la tâche réussit, la ligne est retirée", async () => {
    suivie(2, null);
    hoisted.signaler.mockResolvedValue({
      indexnow: null,
      bing: { configured: true, submitted: 1, failed: 0, echecs: [] },
    });
    startIndexNowWorker();
    await hoisted.processeur!({ data: { urls: [archivee], origin: "cron" } });
    expect(hoisted.signaler.mock.calls[0]![4]).toMatchObject({
      bing: "toujours",
      indexnowDejaFait: true,
    });
    expect(hoisted.hdel).toHaveBeenCalledTimes(1);
  });

  it("il ne reste qu'IndexNow : Bing n'est pas rappelé", async () => {
    suivie(null, 1);
    startIndexNowWorker();
    await hoisted.processeur!({ data: { urls: [archivee], origin: "cron" } });
    expect(hoisted.signaler.mock.calls[0]![4]).toMatchObject({ bing: "jamais" });
  });
});
