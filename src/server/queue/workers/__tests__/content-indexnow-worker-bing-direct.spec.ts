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
  controler: vi.fn(async () => ({ ecarts: [] })),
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
// Après une publication, le worker relit la page servie. Sans ce faux, l'essai appelait le vrai site : la page
// fictive y rend 404 et le contrôle attend 20 s avant de la relire (contrôle joué dans `…-page-servie.spec.ts`).
vi.mock("@/server/content-gen/shared/controle-page-servie", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/shared/controle-page-servie")>()),
  controlerPageServie: hoisted.controler,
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

  /** Une tâche BullMQ de cinq essais : `updateData` garde la charge d'un essai à l'autre. */
  const jouer = async (origin: string, essais: number, suivi?: () => void) => {
    const job = {
      data: { urls: [archivee], origin } as Record<string, unknown>,
      opts: { attempts: 5 },
      attemptsMade: 0,
      updateData: vi.fn(async (d: Record<string, unknown>) => {
        job.data = d;
      }),
    };
    startIndexNowWorker();
    for (; job.attemptsMade < essais; job.attemptsMade++) {
      suivi?.();
      await hoisted.processeur!(job).catch(() => undefined);
    }
    return { modes: hoisted.signaler.mock.calls.map((c) => c[4].bing as string), job };
  };
  const personneNAccepte = (bing: object | null) =>
    // Comme la vraie fonction : en mode « jamais », Bing n'est pas appelé et rend `null`.
    hoisted.signaler.mockImplementation(async (...a: unknown[]) => ({
      indexnow: { accepted: null, attempts: ["503"] },
      bing: (a[4] as { bing: string }).bing === "jamais" ? null : bing,
    }));
  const accepte = { configured: true, submitted: 1, failed: 0, echecs: [] };
  const panne = {
    configured: true,
    submitted: 0,
    failed: 1,
    echecs: [{ statut: 500, detail: "panne" }],
  };

  it.each(["content-gen", "manual", "cron"])(
    "%s : IndexNow échoue cinq fois, Bing a accepté au premier essai : une seule soumission",
    async (origin) => {
      personneNAccepte(accepte);
      const { modes, job } = await jouer(origin, 5);
      expect(modes).toEqual(["toujours", "jamais", "jamais", "jamais", "jamais"]);
      expect(job.data).toMatchObject({ urls: [archivee], origin, bingRepondu: "acceptee" });
    },
  );

  it("lot pris en partie par Bing : il ne repart pas", async () => {
    personneNAccepte({ ...panne, submitted: 1 });
    expect((await jouer("content-gen", 2)).modes).toEqual(["toujours", "jamais"]);
  });

  it("vraie panne de Bing : l'essai suivant retente, rien n'a été pris sur le quota", async () => {
    personneNAccepte(panne);
    expect((await jouer("content-gen", 3)).modes).toEqual(["toujours", "toujours", "toujours"]);
  });

  it("actualité archivée, quota Bing épuisé : pas retentée dans la tâche, et sans échec compté", async () => {
    personneNAccepte(refusQuota);
    const { modes } = await jouer("cron", 5, () => suivie(0, 0));
    expect(modes).toEqual(["toujours", "jamais", "jamais", "jamais", "jamais"]);
    expect(JSON.parse(hoisted.hset.mock.calls.at(-1)![2])).toMatchObject({ bing: 0, indexnow: 1 });
  });

  it("réponse de Bing impossible à retenir (Redis) : la tâche est rejouée comme avant", async () => {
    personneNAccepte(accepte);
    startIndexNowWorker();
    const job = {
      data: { urls: [archivee], origin: "manual" },
      opts: { attempts: 5 },
      attemptsMade: 0,
      updateData: vi.fn().mockRejectedValue(new Error("Connection is closed.")),
    };
    await expect(hoisted.processeur!(job)).rejects.toThrow("aucun endpoint accepté");
  });
});
