// @vitest-environment node
/**
 * F143 — seconde garde « doublon de sujet » d'une actualité, AVANT la rédaction payante : vrai
 * passage dans le traitement du worker (processeur capturé sur le `Worker` simulé), base et
 * fournisseurs simulés. Le générateur n'est jamais appelé quand le job s'arrête, sans coût.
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
    /** Lignes rendues par la lecture du corpus ; null = base en erreur. */
    corpus: null as null | Array<Record<string, unknown>>,
    requetesCorpus: [] as Array<Record<string, unknown>>,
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
      contentGenJob: {
        updateMany,
        findUnique,
        findFirst,
        findMany: vi.fn(async (a: Record<string, unknown>) => {
          // Seule la lecture du corpus de sujets (exclut le job courant) nous concerne ici.
          const w = (a["where"] ?? {}) as Record<string, unknown>;
          if (w["contentType"] !== "blog_from_rss" || !w["id"]) return [];
          etat.requetesCorpus.push(a);
          if (etat.corpus === null) throw new Error("base en erreur");
          return etat.corpus;
        }),
      },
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
import { encoderEmb, extraireEntites } from "@/server/content-gen/rss/sujet-actualite";

const CREE_LE = new Date("2026-12-19T10:00:00Z");
const TITRE = "Sevii lance des agents IA de cyberdéfense pour les PME";
const RESUME = "Selon Sevii, ces agents surveillent les réseaux.";

function jumeau(emb: number[] | null, titre = "Sevii dévoile ses agents de cyberdéfense") {
  return {
    id: "job-0",
    status: "needs_review",
    inputPayload: {
      rssTitle: titre,
      rssDescription: RESUME,
      sujetCle: {
        entitesTitre: ["sevii"],
        entites: extraireEntites(titre, RESUME),
        emb: emb ? encoderEmb(emb) : null,
        modele: "voyage-3@2026-06",
      },
    },
    outputJsonRaw: null,
  };
}

function lancer(extraPayload: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const inputPayload = {
    rssTitle: TITRE,
    rssDescription: RESUME,
    sujetCle: {
      entitesTitre: ["sevii"],
      entites: ["sevii"],
      emb: encoderEmb([1, 0]),
      modele: "voyage-3@2026-06",
    },
    ...extraPayload,
  };
  h.etat.ligne = {
    id: "job-1",
    status: "queued",
    startedAt: null,
    createdAt: CREE_LE,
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
      name: "blog_from_rss",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: "job-1", contentType: "blog_from_rss", inputPayload },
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
  h.etat.corpus = [];
  h.etat.requetesCorpus.length = 0;
  startContentGenWorker();
});

describe("worker — doublon de sujet d'une actualité (F143)", () => {
  it("créée après un jumeau : annulée sans coût, générateur jamais appelé", async () => {
    h.etat.corpus = [jumeau([0.8, 0.6])];
    await lancer();
    const annule = annulations();
    expect(annule).toHaveLength(1);
    expect(String(annule[0]!["errorMessage"])).toContain("Doublon de sujet (avant rédaction)");
    expect(String(annule[0]!["errorMessage"])).toContain("Sevii dévoile");
    expect(annule[0]).not.toHaveProperty("costUsd");
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("ne compare qu'aux jobs créés AVANT celui-ci, hors lui-même", async () => {
    await lancer();
    const where = h.etat.requetesCorpus[0]!["where"] as Record<string, Record<string, unknown>>;
    expect(where["id"]).toEqual({ not: "job-1" });
    expect(where["createdAt"]!["lt"]).toEqual(CREE_LE);
    expect(h.etat.requetesCorpus[0]!["where"]).not.toHaveProperty("status");
  });

  it("aucun jumeau : la rédaction démarre", async () => {
    h.etat.corpus = [jumeau([0, 1], "Rachat d'un éditeur de logiciels comptables")];
    await lancer();
    expect(annulations()).toHaveLength(0);
    expect(h.generate).toHaveBeenCalled();
  });

  it("corpus illisible (base en erreur) : ne bloque pas la rédaction", async () => {
    h.etat.corpus = null;
    await lancer();
    expect(annulations()).toHaveLength(0);
    expect(h.generate).toHaveBeenCalled();
  });

  it("réécriture qualité (judgeIssues) : pas de garde de sujet", async () => {
    h.etat.corpus = [jumeau([0.8, 0.6])];
    await lancer({}, { outputJsonRaw: { judgeIssues: "Corriger l'introduction" } });
    expect(annulations()).toHaveLength(0);
    expect(h.etat.requetesCorpus).toHaveLength(0);
  });

  it("un autre type de contenu n'est pas concerné", async () => {
    h.etat.corpus = [jumeau([0.8, 0.6])];
    h.etat.ligne = {};
    await h.etat.processeur!(
      {
        id: "b",
        name: "blog_article",
        attemptsMade: 0,
        opts: { attempts: 3 },
        data: { contentGenJobId: "job-1", contentType: "blog_article", inputPayload: {} },
        moveToDelayed: vi.fn(),
      },
      "tok",
    ).catch(() => undefined);
    expect(h.etat.requetesCorpus).toHaveLength(0);
  });
});
