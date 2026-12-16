// @vitest-environment node
/**
 * Après un ping IndexNow réussi d'une publication (origin « content-gen »), la page servie est
 * contrôlée en lecture seule ; un écart est signalé, jamais bloquant pour le job.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  processeur: null as null | ((job: { data: unknown }) => Promise<void>),
  controler: vi.fn(),
  alerter: vi.fn(),
  set: vi.fn(async () => "OK"),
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
vi.mock("@/lib/indexnow", () => ({
  signalerAuxMoteurs: vi.fn(async () => ({
    indexnow: { accepted: "ok", attempts: [] },
    bing: null,
  })),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: vi.fn(async () => ({ active: false })),
}));
vi.mock("@/lib/redis", () => ({
  redis: { incr: vi.fn(async () => 1), expire: vi.fn(), del: vi.fn(), set: hoisted.set },
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertIndexNowFailStreak: vi.fn(),
  alertPageServieEcart: hoisted.alerter,
}));
vi.mock("@/server/content-gen/shared/controle-page-servie", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/shared/controle-page-servie")>()),
  controlerPageServie: hoisted.controler,
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

const URL_BLOG = "https://axion-ia.com/fr/blog/x";

describe("content-indexnow-worker : contrôle de la page servie", () => {
  let startIndexNowWorker: typeof import("../content-indexnow-worker").startIndexNowWorker;

  // L'import froid du worker dépasse le délai par défaut de 5 s sur le runner de CI.
  beforeAll(async () => {
    process.env["REDIS_URL"] = "redis://localhost:6379";
    process.env["INDEXNOW_KEY"] = "k".repeat(32);
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
    ({ startIndexNowWorker } = await import("../content-indexnow-worker"));
  }, 60_000);

  beforeEach(() => {
    hoisted.controler.mockReset();
    hoisted.alerter.mockReset();
    hoisted.set.mockReset();
    hoisted.set.mockResolvedValue("OK");
    process.env["REDIS_URL"] = "redis://localhost:6379";
    process.env["INDEXNOW_KEY"] = "k".repeat(32);
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    startIndexNowWorker();
  });

  it("signale un écart sans faire échouer le job", async () => {
    hoisted.controler.mockResolvedValue({
      url: URL_BLOG,
      ecarts: [{ code: "canonique-absente", detail: "d" }],
    });
    await expect(
      hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "content-gen" } }),
    ).resolves.toBeUndefined();
    expect(hoisted.alerter).toHaveBeenCalledWith(URL_BLOG, ["canonique-absente : d"]);
  });
  it("même URL déjà signalée dans les 24 h : pas de seconde alerte", async () => {
    hoisted.controler.mockResolvedValue({
      url: URL_BLOG,
      ecarts: [{ code: "canonique-absente", detail: "d" }],
    });
    hoisted.set.mockResolvedValue("" as string);
    await hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "content-gen" } });
    expect(hoisted.alerter).not.toHaveBeenCalled();
  });
  it("lecture non concluante (réseau, 5xx) : journal seulement, aucune alerte", async () => {
    hoisted.controler.mockResolvedValue({
      url: URL_BLOG,
      ecarts: [{ code: "http-statut-transitoire", detail: "statut 503" }],
    });
    await hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "content-gen" } });
    expect(hoisted.alerter).not.toHaveBeenCalled();
  });
  it("l'alerte qui échoue n'échoue pas le job", async () => {
    hoisted.controler.mockResolvedValue({
      url: URL_BLOG,
      ecarts: [{ code: "canonique-absente", detail: "d" }],
    });
    hoisted.alerter.mockRejectedValue(new Error("telegram"));
    await expect(
      hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "content-gen" } }),
    ).resolves.toBeUndefined();
  });
  it("page conforme : aucune alerte", async () => {
    hoisted.controler.mockResolvedValue({ url: URL_BLOG, ecarts: [] });
    await hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "content-gen" } });
    expect(hoisted.controler).toHaveBeenCalledTimes(1);
    expect(hoisted.alerter).not.toHaveBeenCalled();
  });
  it("une exception du contrôle n'échoue pas le job", async () => {
    hoisted.controler.mockRejectedValue(new Error("x"));
    await expect(
      hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "content-gen" } }),
    ).resolves.toBeUndefined();
  });
  it("origines manuelle/cron et pages hors blog : non contrôlées", async () => {
    await hoisted.processeur!({ data: { urls: [URL_BLOG], origin: "manual" } });
    await hoisted.processeur!({
      data: { urls: ["https://axion-ia.com/fr/villes/lyon"], origin: "content-gen" },
    });
    expect(hoisted.controler).not.toHaveBeenCalled();
  });
});
