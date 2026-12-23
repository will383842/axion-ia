// @vitest-environment node
/**
 * Arrêt « mot-clé saisi déjà visé » : vrai passage dans le traitement du worker (processeur
 * capturé sur le `Worker` simulé), base et fournisseurs simulés. Le contrôle est AVANT l'appel IA :
 * le générateur n'est jamais appelé quand le job s'arrête.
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
  reserverPlafondJour: async () => ({ reserve: true }),
}));
vi.mock("@/server/content-gen/queue/plafond-jour", () => ({
  plafondJourUsdEffectif: async () => 1000,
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

const MOT = "Réglementation IA";

function lancer(inputPayload: Record<string, unknown>, extra: Record<string, unknown> = {}) {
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
    ...extra,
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
const annulations = () => h.etat.ecritures.filter((d) => d["status"] === "cancelled");

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  process.env.REDIS_URL = "redis://localhost:6379";
  h.etat.ecritures.length = 0;
  h.etat.vises = { requetes: new Set([normaliserRequete(MOT)]), titres: [], complet: true };
  startContentGenWorker();
});

describe("worker — mot-clé saisi déjà visé", () => {
  it("mot-clé saisi déjà visé : annulé, générateur jamais appelé, verrou rendu", async () => {
    await lancer({ primaryKeyword: "reglementation ia" });
    const annule = annulations();
    expect(annule).toHaveLength(1);
    expect(String(annule[0]!["errorMessage"])).toContain("Sujet déjà couvert");
    expect(String(annule[0]!["errorMessage"])).toContain("reglementation ia");
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.release).toHaveBeenCalledWith("reglementation ia", "job-1");
  });

  it("le contrôle reçoit le job courant et sa date de création", async () => {
    await lancer({ primaryKeyword: MOT });
    expect(h.charger).toHaveBeenCalledWith("job-1", new Date("2026-12-19T10:00:00Z"));
  });

  it("régénération (refreshArticleId) : non arrêtée par ce contrôle", async () => {
    await lancer({ primaryKeyword: MOT, refreshArticleId: "art-1" });
    expect(annulations()).toHaveLength(0);
    // Preuve que le job est allé jusqu'au générateur (et non refusé en amont par F130).
    expect(h.generate).toHaveBeenCalled();
  });

  it("régénération qualité (judgeIssues présent) : non arrêtée", async () => {
    await lancer(
      { primaryKeyword: MOT },
      { outputJsonRaw: { judgeIssues: "Corriger l'introduction" } },
    );
    expect(annulations()).toHaveLength(0);
  });

  it("mot-clé non visé : non arrêté par ce contrôle", async () => {
    h.etat.vises = { requetes: new Set(["autre sujet"]), titres: [], complet: true };
    await lancer({ primaryKeyword: MOT });
    expect(annulations()).toHaveLength(0);
  });

  it("F132 : en réécriture, le générateur reçoit l'ancien titre et l'ancien metaTitle", async () => {
    await lancer(
      { primaryKeyword: MOT },
      {
        outputJsonRaw: {
          judgeIssues: "Corriger l'introduction",
          title: "  Mon titre actuel ",
          metaTitle: "Mon metaTitle actuel",
        },
      },
    );
    expect(h.generate).toHaveBeenCalled();
    const entree = (h.generate.mock.calls as unknown as Array<[Record<string, unknown>]>)[0]![0];
    expect(entree["ancienTitre"]).toBe("Mon titre actuel");
    expect(entree["ancienMetaTitle"]).toBe("Mon metaTitle actuel");
  });

  it("F132 : en première génération, ni ancien titre ni ancien metaTitle", async () => {
    h.etat.vises = { requetes: new Set(["autre sujet"]), titres: [], complet: true };
    await lancer({ primaryKeyword: MOT });
    expect(h.generate).toHaveBeenCalled();
    const entree = (h.generate.mock.calls as unknown as Array<[Record<string, unknown>]>)[0]![0];
    expect(entree).not.toHaveProperty("ancienTitre");
    expect(entree).not.toHaveProperty("ancienMetaTitle");
  });
});
