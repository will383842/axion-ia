// @vitest-environment node
/**
 * Budget jamais bloquant — plafond mensuel atteint PENDANT la génération (fournisseur ou réserve
 * Qualiopi) : le job repasse `queued`, le brouillon payé est gardé, jamais `failed` (vrai
 * `reporterBorne`). Harnais de « guide absent ».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
      article: { findUnique: articleFindUnique, findMany: async () => [] },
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
    doctrine: vi.fn(),
    banniere: vi.fn(async (..._a: unknown[]) => "envoye"),
    reserver: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ reserve: true })),
    signaler: vi.fn(async (..._a: unknown[]) => undefined),
    seuil: vi.fn(async (..._a: unknown[]) => undefined),
    lever: vi.fn(async (..._a: unknown[]) => undefined),
    charger: vi.fn(async () => etat.vises),
    marqueurs: new Set<string>(),
    envoyer: vi.fn(async (_t: string): Promise<boolean> => true),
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
vi.mock("@/server/content-gen/providers/blog-claude-ledger", async (orig) => ({
  ...(await orig<object>()),
  coutCumuleJobUsd: async () => 0,
}));
vi.mock("@/server/content-gen/quality/doctrine-check", async (orig) => ({
  ...(await orig<object>()),
  checkDoctrine: (...a: unknown[]) => h.doctrine(...a),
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
  signalerBudget: (...a: unknown[]) => h.banniere(...a),
  depsParDefaut: () => ({
    maintenant: () => new Date(),
    poserMarqueur: async (cle: string) => {
      if (h.marqueurs.has(cle)) return false;
      h.marqueurs.add(cle);
      return true;
    },
    libererMarqueur: async (cle: string) => {
      h.marqueurs.delete(cle);
    },
    envoyer: h.envoyer,
  }),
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

import { DelayedError } from "bullmq";
import { startContentGenWorker } from "../content-gen-worker";
import { PlafondMensuelError } from "@/server/content-gen/providers/plafond-mensuel-error";
import { BlogClaudeRefusError } from "@/server/content-gen/providers/blog-claude-ledger";
import { MARQUEUR_GENERATION_TERMINEE } from "@/server/content-gen/queue/reprise-et-budget";
import { normaliserRequete } from "@/server/content-gen/strategie/carte-requetes";

const moveToDelayed = vi.fn(async (..._a: unknown[]) => undefined);
const updateData = vi.fn(async (..._a: unknown[]) => undefined);

function lancer(id = "job-1", outputJsonRaw: unknown = null) {
  const inputPayload = { primaryKeyword: "sujet neuf" };
  h.etat.ligne = {
    id,
    status: "queued",
    startedAt: null,
    createdAt: new Date("2026-12-19T10:00:00Z"),
    createdBy: "u1",
    idempotencyKey: null,
    inputPayload,
    outputJsonRaw,
    correlationId: null,
    campaignId: null,
  };
  return h.etat.processeur!(
    {
      id: `bull-${id}`,
      name: "generate",
      token: "tok",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: id, contentType: "blog_article", inputPayload },
      moveToDelayed,
      updateData,
    },
    "tok",
  ).then(
    () => null,
    (e: unknown) => e,
  );
}

const BROUILLON = {
  [MARQUEUR_GENERATION_TERMINEE]: true,
  title: "Titre",
  metaTitle: "Titre",
  metaDescription: "Description",
  slug: "titre",
  bodyHtml: "<p>x</p>",
  bodyText: "x",
  citations: [],
  faqs: [],
  totalCostUsd: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "");
  h.etat.ecritures.length = 0;
  h.etat.vises = { requetes: new Set([normaliserRequete("autre")]), titres: [], complet: true };
  h.reserver.mockResolvedValue({ reserve: true });
  startContentGenWorker();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const mensuelOpenAi = () => new PlafondMensuelError("Cost cap reached for openai", "openai");
const reserveQualiopi = () =>
  new BlogClaudeRefusError("Réserve Qualiopi entamée", "reserve_qualiopi");
const statuts = () => h.etat.ecritures.map((e) => e["status"]).filter(Boolean);

describe("worker — plafond mensuel atteint en cours de génération", () => {
  it.each([
    ["plafond mensuel OpenAI", mensuelOpenAi],
    ["réserve Qualiopi", reserveQualiopi],
  ])("%s, avant tout texte : queued et reporté, jamais failed", async (_nom, erreur) => {
    h.generate.mockRejectedValue(erreur());
    expect(await lancer()).toBeInstanceOf(DelayedError);
    expect(statuts().at(-1)).toBe("queued");
    expect(statuts()).not.toContain("failed");
    expect(statuts()).not.toContain("cancelled");
    expect(h.etat.ligne["errorMessage"]).toBe("report_plafond_mois: 1");
    expect(moveToDelayed).toHaveBeenCalledTimes(1);
    expect(updateData).toHaveBeenCalledWith(expect.objectContaining({ reportsBudget: 1 }));
  });

  it("brouillon déjà écrit : gardé, job queued", async () => {
    h.doctrine.mockImplementation(() => {
      throw mensuelOpenAi();
    });
    expect(await lancer("job-1", BROUILLON)).toBeInstanceOf(DelayedError);
    expect(statuts().at(-1)).toBe("queued");
    expect(statuts()).not.toContain("failed");
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.etat.ligne["outputJsonRaw"]).toMatchObject({ bodyHtml: "<p>x</p>" });
  });

  it("refus Claude du mois : bannière `blog_mois` ; OpenAI : bannière existante seulement", async () => {
    h.generate.mockRejectedValue(reserveQualiopi());
    await lancer();
    expect(h.banniere).toHaveBeenCalledWith({ budget: "blog_mois", niveau: "bloque" });
    h.banniere.mockClear();
    h.generate.mockRejectedValue(mensuelOpenAi());
    await lancer("job-2");
    expect(h.banniere).not.toHaveBeenCalled();
  });

  it("une erreur ordinaire reste un échec", async () => {
    h.generate.mockRejectedValue(new Error("panne"));
    await lancer();
    expect(statuts().at(-1)).toBe("failed");
    expect(moveToDelayed).not.toHaveBeenCalled();
  });
});
