// @vitest-environment node
/**
 * C33 — le worker de contenu alerte quand le plafond du jour refuse une réservation, efface la
 * bannière quand elle passe, et la décision (report, aucun appel payant) ne change jamais.
 * Même harnais que « mot-clé saisi déjà visé » (vrai passage dans le traitement du worker).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: null as null | ((job: unknown, token?: string) => Promise<unknown>),
    ligne: {} as Record<string, unknown>,
    ecritures: [] as Array<Record<string, unknown>>,
    vises: { requetes: new Set<string>(), titres: [], complet: true } as {
      requetes: Set<string>;
      titres: never[];
      complet: boolean;
    },
  };
  const updateMany = vi.fn(async (a: { data: Record<string, unknown> }) => {
    etat.ecritures.push(a.data);
    // La ligne relue ensuite (propriété du job, état) reflète ce qui vient d'être écrit.
    Object.assign(etat.ligne, a.data);
    return { count: 1 };
  });
  const findUnique = vi.fn(async () => etat.ligne);
  // F130 — un refresh passe par `articleRegenerable` : article d'origine IA connu, aucun autre
  // refresh actif sur le même article.
  const findFirst = vi.fn(async () => null);
  const articleFindUnique = vi.fn(async () => ({ generatedByJobId: "src" }));
  const prisma = new Proxy(
    {
      contentGenJob: { updateMany, findUnique, findFirst },
      article: { findUnique: articleFindUnique },
    } as Record<string, unknown>,
    {
      get(cible, nom: string) {
        if (nom in cible) return cible[nom];
        return new Proxy(
          {},
          {
            get: (_t, m: string) => async () =>
              m === "count" ? 0 : m.startsWith("findMany") ? [] : null,
          },
        );
      },
    },
  );
  return {
    etat,
    prisma,
    generate: vi.fn(async () => {
      throw new Error("GENERATEUR_APPELE");
    }),
    release: vi.fn(async () => undefined),
    reserver: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ reserve: true })),
    signaler: vi.fn(async (..._a: unknown[]) => undefined),
    seuil: vi.fn(async (..._a: unknown[]) => undefined),
    lever: vi.fn(async (..._a: unknown[]) => undefined),
    charger: vi.fn(async () => etat.vises),
  };
});

vi.mock("bullmq", () => {
  class Worker {
    constructor(_nom: string, processeur: (job: unknown, token?: string) => Promise<unknown>) {
      h.etat.processeur = processeur;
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
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => 0,
}));
vi.mock("@/server/content-gen/chaine/branchement/repli-depot-io", () => ({
  NOM_TACHE_RELECTURE: "chaine-relecture",
  replierEnRelectureHumaine: vi.fn(async () => undefined),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("@/server/content-gen/queue/reports-et-reservation", async (orig) => ({
  ...(await orig<object>()),
  reserverPlafondJour: (...a: unknown[]) => h.reserver(...a),
}));
vi.mock("@/server/content-gen/alertes-budget", () => ({
  signalerBlocageJour: (...a: unknown[]) => h.signaler(...a),
  signalerSeuilJour: (...a: unknown[]) => h.seuil(...a),
  leverBlocageJour: (...a: unknown[]) => h.lever(...a),
}));
vi.mock("@/server/content-gen/queue/plafond-jour", () => ({
  plafondJourUsdEffectif: async () => 15,
  depenseDuJourParisUsd: async () => 12,
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
  alertReportsMax: vi.fn(),
}));
vi.mock("./../content-quality-improver-worker", () => ({ addQualityLoopSpend: vi.fn() }));
vi.mock("../lib-report-borne", () => ({ reporterBorne: vi.fn(async () => undefined) }));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({ generate: h.generate }),
}));
vi.mock("@/server/content-gen/lib/keyword-lock", () => ({
  acquireKeywordLock: async () => true,
  releaseKeywordLock: h.release,
  KEYWORD_LOCK_TTL_SEC: 60,
}));
vi.mock("@/server/content-gen/lib/sujet-deja-publie", () => ({
  slugSujetDejaPris: async () => null,
}));
vi.mock("@/server/content-gen/lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<object>()),
  chargerMotsClesDejaVises: h.charger,
}));

import { startContentGenWorker } from "../content-gen-worker";
import { normaliserRequete } from "@/server/content-gen/strategie/carte-requetes";

const attendre = () => new Promise((r) => setTimeout(r, 0));

function lancer() {
  const inputPayload = { primaryKeyword: "sujet neuf" };
  h.etat.ligne = {
    id: "job-1",
    status: "queued",
    startedAt: null,
    createdAt: new Date("2026-12-19T10:00:00Z"),
    createdBy: "u1",
    idempotencyKey: null,
    inputPayload,
    outputJsonRaw: null,
    correlationId: null,
    campaignId: null,
  };
  return h.etat.processeur!(
    {
      id: "bull-1",
      name: "generate",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: "job-1", contentType: "blog_article", inputPayload },
      moveToDelayed: vi.fn(),
    },
    "tok",
  ).catch(() => undefined);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  process.env.REDIS_URL = "redis://localhost:6379";
  h.etat.ecritures.length = 0;
  h.etat.vises = { requetes: new Set([normaliserRequete("autre")]), titres: [], complet: true };
  h.reserver.mockResolvedValue({ reserve: true });
  startContentGenWorker();
});

describe("worker — alerte de budget à la réservation du plafond du jour", () => {
  it("réservation refusée : alerte appelée, aucun appel payant (décision inchangée)", async () => {
    h.reserver.mockResolvedValue({
      reserve: false,
      motif: "plafond_atteint",
      message: "Plafond du jour atteint",
    });
    await lancer();
    expect(h.signaler).toHaveBeenCalledWith("plafond_atteint", 15, expect.any(Function));
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.lever).not.toHaveBeenCalled();
  });

  it("l'alerte qui rejette ne change pas la décision de refus", async () => {
    h.reserver.mockResolvedValue({
      reserve: false,
      motif: "registre_illisible",
      message: "illisible",
    });
    h.signaler.mockRejectedValueOnce(new Error("HS"));
    await lancer();
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("réservation acceptée : bannière levée puis seuil 80 % évalué, génération lancée", async () => {
    await lancer();
    await attendre();
    expect(h.lever).toHaveBeenCalledTimes(1);
    expect(h.seuil).toHaveBeenCalledWith(15, expect.any(Function));
    expect(h.signaler).not.toHaveBeenCalled();
    expect(h.generate).toHaveBeenCalled();
  });
});
