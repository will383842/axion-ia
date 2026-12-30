/**
 * Vrai worker d'écriture : la place d'article est prise avant l'argent et avant tout appel payant,
 * rendue si rien n'a commencé, gardée dès qu'un appel payant a pu partir.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    job: {} as Record<string, unknown>,
  };
  // La prise écrit `startedAt` : la relecture du job doit le voir, sinon l'exécution se croit relancée.
  const updateMany = vi.fn(async (a: unknown) => {
    Object.assign(etat.job, (a as { data: object }).data);
    return { count: 1 };
  });
  const prendre = vi.fn();
  const rendre = vi.fn(async (_id: string, _jour: string) => undefined);
  const reserver = vi.fn(async () => 0);
  const generer = vi.fn(async () => {
    throw new Error("fournisseur en panne");
  });
  const dedup = vi.fn(async () => ({ passed: true }) as { passed: boolean; reason?: string });
  const bloque = vi.fn(async () => undefined);
  const prisma = new Proxy(
    {
      contentGenJob: {
        findUnique: async () => ({ ...etat.job }),
        updateMany,
        count: async () => 0,
      },
      coverageCampaign: { findUnique: async () => ({ status: "running", archivedAt: null }) },
    } as Record<string, unknown>,
    {
      get(cible, nom: string) {
        if (nom in cible) return cible[nom];
        return new Proxy(
          {},
          {
            get: (_t, m: string) => async () =>
              m === "count"
                ? 0
                : m.startsWith("findMany")
                  ? []
                  : m.startsWith("find")
                    ? null
                    : { count: 0 },
          },
        );
      },
    },
  );
  return { etat, updateMany, prendre, rendre, reserver, generer, dedup, bloque, prisma };
});

vi.mock("bullmq", () => {
  class Worker {
    constructor(_n: string, proc: (job: unknown) => Promise<unknown>) {
      h.etat.processeur = proc;
    }
    on() {
      return this;
    }
    close() {
      return Promise.resolve();
    }
  }
  class Queue {
    add() {
      return Promise.resolve();
    }
  }
  class UnrecoverableError extends Error {}
  class DelayedError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
// Le reste du pipeline touche Redis : sans ce double, il attend les reconnexions.
vi.mock("@/lib/redis", () => ({
  redis: new Proxy({}, { get: (_t, m) => async () => (m === "set" ? "OK" : null) }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: h.reserver,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("@/server/content-gen/queue/place-article-io", () => ({
  portPlacesArticlesReel: () => ({ prendre: h.prendre, rendre: h.rendre }),
}));
vi.mock("@/server/content-gen/alertes-budget", () => ({
  leverBlocageJour: async () => undefined,
  signalerBlocageJour: h.bloque,
  signalerBudget: async () => undefined,
  signalerSeuilJour: async () => undefined,
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/content-gen/quality/dedup-guard", () => ({
  checkDedup: h.dedup,
  titleOfPayload: () => "Titre",
}));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({ generate: h.generer }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));

import { MARQUEUR_GENERATION_TERMINEE } from "@/server/content-gen/queue/reprise-et-budget";
import { startContentGenWorker } from "../content-gen-worker";

const moveToDelayed = vi.fn(async (_t: number) => undefined);
const updateData = vi.fn(async (_d: unknown) => undefined);

const lancer = (data: Record<string, unknown> = {}) => {
  startContentGenWorker();
  return h.etat.processeur!({
    id: "gen-job-1",
    name: "generate",
    attemptsMade: 0,
    opts: { attempts: 3 },
    moveToDelayed,
    updateData,
    data: {
      contentGenJobId: "job-1",
      contentType: "blog_article",
      inputPayload: { primaryKeyword: "mot" },
      ...data,
    },
  });
};
const messages = () =>
  h.updateMany.mock.calls.map(
    (c) => (c[0] as { data: { errorMessage?: string | null } }).data.errorMessage,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  process.env["REDIS_URL"] = "redis://localhost:6379";
  h.prendre.mockResolvedValue({ etat: "nouvelle", jour: "2026-12-29" });
  h.reserver.mockResolvedValue(0);
  h.dedup.mockResolvedValue({ passed: true });
  h.etat.job = {
    id: "job-1",
    idempotencyKey: "cle",
    status: "queued",
    contentType: "blog_article",
    campaignId: "c1",
    startedAt: null,
    updatedAt: new Date("2026-12-28T10:00:00Z"),
    createdAt: new Date("2026-12-28T10:00:00Z"),
    errorMessage: null,
    createdBy: null,
    qualityImprovementAttempts: 0,
    inputPayload: { primaryKeyword: "mot" },
    outputJsonRaw: null,
  };
});

describe("worker : plafond d'articles du jour", () => {
  it("plus de place : reporté à demain, ni argent réservé, ni appel, ni alerte budget", async () => {
    h.prendre.mockResolvedValue({ etat: "pleine" });
    await expect(lancer({ reports: 99, reportsBudget: 4 })).rejects.toThrow();
    // Plafond par défaut sous relecture obligatoire : 3.
    expect(h.prendre).toHaveBeenCalledWith("job-1", 3);
    expect(moveToDelayed).toHaveBeenCalled();
    expect(messages()).toEqual(["report_plafond_articles: en attente d'une place du jour"]);
    expect(h.updateMany.mock.calls[0]![0]).toMatchObject({
      data: { status: "queued", updatedAt: h.etat.job["updatedAt"] },
    });
    expect(updateData).not.toHaveBeenCalled();
    expect(h.reserver).not.toHaveBeenCalled();
    expect(h.generer).not.toHaveBeenCalled();
    expect(h.bloque).not.toHaveBeenCalled();
  });

  it("budget en argent refusé juste après : la place est rendue", async () => {
    h.reserver.mockResolvedValue(10_000);
    await expect(lancer()).rejects.toThrow();
    expect(h.rendre).toHaveBeenCalledWith("job-1", "2026-12-29");
    expect(messages()[0]).toMatch(/^report_plafond_jour/);
  });

  it("arrêté avant l'écriture (doublon) : la place est rendue", async () => {
    h.dedup.mockResolvedValue({ passed: false, reason: "doublon" });
    await lancer();
    expect(h.generer).not.toHaveBeenCalled();
    expect(h.rendre).toHaveBeenCalledWith("job-1", "2026-12-29");
  });

  it("appel payant parti puis échec : la place est gardée", async () => {
    await expect(lancer()).rejects.toThrow();
    expect(h.generer).toHaveBeenCalled();
    expect(h.rendre).not.toHaveBeenCalled();
  });

  it("nouvel essai du même job (place déjà prise) : jamais rendue ni recomptée", async () => {
    h.prendre.mockResolvedValue({ etat: "deja", jour: "2026-12-29" });
    h.dedup.mockResolvedValue({ passed: false, reason: "doublon" });
    await lancer();
    expect(h.rendre).not.toHaveBeenCalled();
  });

  it.each([
    ["hors campagne", () => (h.etat.job["campaignId"] = null), {}],
    ["génération à la demande", () => (h.etat.job["inputPayload"] = { adhoc: true }), {}],
    [
      "régénération d'un article",
      () => (h.etat.job["inputPayload"] = { refreshArticleId: "a1" }),
      {},
    ],
    ["relance depuis la console", () => undefined, { lancementManuel: true }],
    [
      "réécriture d'un article",
      () => (h.etat.job["outputJsonRaw"] = { judgeIssues: "à revoir" }),
      {},
    ],
    [
      "brouillon déjà payé",
      () =>
        (h.etat.job["outputJsonRaw"] = {
          [MARQUEUR_GENERATION_TERMINEE]: true,
          title: "T",
          bodyHtml: "<p>x</p>",
        }),
      {},
    ],
  ])("jamais retenu : %s", async (_nom, preparer, data) => {
    h.prendre.mockResolvedValue({ etat: "pleine" });
    preparer();
    await lancer(data).catch(() => undefined);
    expect(h.prendre).not.toHaveBeenCalled();
    expect(messages()).not.toContainEqual(expect.stringContaining("plafond_articles"));
  });

  it("voie du plan 365 en publication automatique : son propre plafond", async () => {
    vi.stubEnv("CONTENT_PLAN_365_PUBLICATION_AUTO", "true");
    h.etat.job["inputPayload"] = { plan365: {} };
    h.prendre.mockResolvedValue({ etat: "pleine" });
    await expect(lancer()).rejects.toThrow();
    expect(h.prendre).toHaveBeenCalledWith("job-1", 20);
    vi.unstubAllEnvs();
  });

  it("Redis illisible : l'article n'est pas retenu, la réservation d'argent décide", async () => {
    h.prendre.mockRejectedValue(new Error("redis : délai dépassé"));
    await lancer().catch(() => undefined);
    expect(h.reserver).toHaveBeenCalled();
    expect(h.generer).toHaveBeenCalled();
    expect(h.rendre).not.toHaveBeenCalled();
  });
});
