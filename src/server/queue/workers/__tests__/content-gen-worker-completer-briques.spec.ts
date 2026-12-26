// @vitest-environment node
/**
 * PQ-BRIQUES — interrupteur CONTENU_COMPLETER_BRIQUES_V1 : vrai passage dans le traitement du
 * worker (processeur capturé), base et fournisseurs simulés. Éteint : aucun appel au modèle.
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
    generate: vi.fn(),
    modele: vi.fn(async () => ({ output: "{}", costUsd: 0.01 })),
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
vi.mock("@/server/content-gen/providers/provider-router", async (orig) => ({
  ...(await orig<object>()),
  generate: h.modele,
}));
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => 0,
  coutHorsVerificationWebJobUsd: async () => 0,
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

vi.mock("@/server/content-gen/fact-check/verification-web-elargie", async (orig) => ({
  ...(await orig<object>()),
  verifierSortie: vi.fn(async (sortie: object) => ({
    ...sortie,
    verificationWeb: { statut: "complete", verdicts: [], sources: [] },
  })),
}));

import { verifierSortie } from "@/server/content-gen/fact-check/verification-web-elargie";
import { startContentGenWorker } from "../content-gen-worker";

import { logStep } from "@/server/content-gen/shared/generation-log";

const article = () => ({
  title: "Comment relancer ses impayés ?",
  metaTitle: "Relancer ses impayés",
  metaDescription: "Relancer ses impayés sans y passer ses soirées.",
  slug: "relancer-impayes",
  directAnswer: "Trop court.",
  bodyHtml: "<h2>Préparer les relances</h2><p>Texte.</p>",
  bodyText: "Texte.",
  faq: [],
  tags: [],
  totalCostUsd: 0.1,
  citations: [],
});

const appelsBriques = () =>
  (h.modele.mock.calls as unknown as Array<[{ systemPrompt?: string }]>).filter(([req]) =>
    req.systemPrompt?.startsWith("Tu complètes un article"),
  );

async function lancer(contentType = "blog_article") {
  h.etat.ligne = {
    id: "job-1",
    status: "queued",
    startedAt: null,
    createdAt: new Date("2026-12-19T10:00:00Z"),
    createdBy: "u1",
    idempotencyKey: null,
    inputPayload: {},
    outputJsonRaw: null,
    correlationId: null,
    campaignId: null,
  };
  const sortie = article();
  h.generate.mockResolvedValue(sortie);
  await h.etat.processeur!(
    {
      id: "bull-1",
      name: "generate",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: "job-1", contentType, inputPayload: {} },
      moveToDelayed: vi.fn(),
    },
    "tok",
  ).catch(() => undefined);
  return sortie;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  process.env.REDIS_URL = "redis://localhost:6379";
  h.etat.vises = { requetes: new Set(), titres: [], complet: true };
  startContentGenWorker();
});
afterEach(() => vi.unstubAllEnvs());

describe("worker — interrupteur CONTENU_COMPLETER_BRIQUES_V1", () => {
  it.each(["", "1", "TRUE"])("réglage « %s » : zéro appel, article inchangé", async (v) => {
    vi.stubEnv("CONTENU_COMPLETER_BRIQUES_V1", v);
    const sortie = await lancer();
    expect(h.generate).toHaveBeenCalled();
    expect(appelsBriques()).toHaveLength(0);
    expect(sortie).toEqual(article());
    // Ce que le worker ENREGISTRE porte l'article tel que le générateur l'a rendu.
    const ecrit = h.etat.ecritures.map((d) => d["outputJsonRaw"]).filter(Boolean);
    expect(ecrit.at(-1)).toMatchObject({ faq: [], directAnswer: "Trop court." });
    expect(logStep).not.toHaveBeenCalledWith(
      "job-1",
      "validation",
      expect.stringContaining("Briques"),
      expect.anything(),
    );
  });

  it("réglage « true » : l'étape tourne", async () => {
    vi.stubEnv("CONTENU_COMPLETER_BRIQUES_V1", "true");
    await lancer();
    expect(appelsBriques().length).toBeGreaterThan(0);
    expect(logStep).toHaveBeenCalledWith(
      "job-1",
      "validation",
      expect.stringContaining("Briques"),
      expect.anything(),
    );
  });
});

describe("worker — briques et vérification web allumées ensemble (#4819, point 5)", () => {
  const verifs = () => vi.mocked(verifierSortie).mock;
  beforeEach(() => {
    vi.stubEnv("CONTENU_VERIFICATION_WEB_ELARGIE", "true");
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
  });

  it("les briques sont complétées D'ABORD, puis vérifiées, une seule fois", async () => {
    vi.stubEnv("CONTENU_COMPLETER_BRIQUES_V1", "true");
    await lancer("guide_pilier");
    expect(appelsBriques().length).toBeGreaterThan(0);
    expect(verifs().calls).toHaveLength(1);
    const derniereBrique = Math.max(...h.modele.mock.invocationCallOrder);
    expect(verifs().invocationCallOrder[0]!).toBeGreaterThan(derniereBrique);
    // Note enregistrée avec l'article.
    const ecrit = h.etat.ecritures.map((d) => d["outputJsonRaw"]).filter(Boolean);
    expect(ecrit.at(-1)).toMatchObject({ verificationWeb: { statut: "complete" } });
  });

  it("briques éteintes : la vérification reste à sa place, une seule fois", async () => {
    await lancer("guide_pilier");
    expect(appelsBriques()).toHaveLength(0);
    expect(verifs().calls).toHaveLength(1);
  });

  it("vérification éteinte : aucun appel", async () => {
    vi.stubEnv("CONTENU_COMPLETER_BRIQUES_V1", "true");
    vi.stubEnv("CONTENU_VERIFICATION_WEB_ELARGIE", "");
    await lancer("guide_pilier");
    expect(verifs().calls).toHaveLength(0);
  });
});
