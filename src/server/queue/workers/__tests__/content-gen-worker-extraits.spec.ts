// @vitest-environment node
/**
 * AUD-L5-EXTRAITS-WORKER — le worker attend le cache des extraits de sources avant toute étape qui
 * choisit des sources externes. Réglage éteint : aucune lecture, même résultat. Harnais de « guide
 * de conviction absent ».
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
  const lireConfig = vi.fn(async (..._a: unknown[]) => [] as unknown[]);
  const prisma = new Proxy(
    {
      contentGenConfig: { findMany: lireConfig },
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
    lireConfig,
    reel: null as null | typeof import("@/server/content-gen/links/extraits-sources"),
    attendre: vi.fn(async (..._a: unknown[]): Promise<number> => 0),
    generate: vi.fn(async () => {
      throw new Error("GENERATEUR_APPELE");
    }),
    release: vi.fn(async () => undefined),
    reserver: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ reserve: true })),
    signaler: vi.fn(async (..._a: unknown[]) => undefined),
    seuil: vi.fn(async (..._a: unknown[]) => undefined),
    lever: vi.fn(async (..._a: unknown[]) => undefined),
    charger: vi.fn(async () => etat.vises),
    marqueurs: new Set<string>(),
    envoyer: vi.fn(async (_t: string): Promise<boolean> => true),
  };
});

vi.mock("@/server/content-gen/links/extraits-sources", async (orig) => {
  const reel = await orig<typeof import("@/server/content-gen/links/extraits-sources")>();
  h.reel = reel;
  return { ...reel, attendreExtraits: (...a: unknown[]) => h.attendre(...a) };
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

import { startContentGenWorker } from "../content-gen-worker";

const lancer = () => {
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
      id: "bull-job-1",
      name: "generate",
      token: "tok",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: "job-1", contentType: "blog_article", inputPayload },
      moveToDelayed: vi.fn(async () => undefined),
      updateData: vi.fn(async () => undefined),
    },
    "tok",
  ).then(
    () => null,
    (e: unknown) => e,
  );
};

/** Lectures en base du cache des extraits (les autres réglages sont ignorés). */
const lecturesExtraits = () =>
  h.lireConfig.mock.calls.filter((c) => JSON.stringify(c[0]).includes("extrait_source_"));

/** Ce que le job produit, sans les horodatages. */
const resultat = async () => {
  h.etat.ecritures.length = 0;
  h.generate.mockClear();
  const erreur = await lancer();
  return {
    erreur: String(erreur),
    ecritures: h.etat.ecritures.map((e) => ({
      status: e["status"],
      errorMessage: e["errorMessage"],
    })),
    generation: h.generate.mock.calls,
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "");
  vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "");
  vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", "");
  h.etat.vises = { requetes: new Set<string>(), titres: [], complet: true };
  h.attendre.mockReset();
  h.attendre.mockImplementation(async () => h.reel!.attendreExtraits());
  h.reel?.viderCacheExtraits();
  startContentGenWorker();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("worker — extraits de sources avant l'injection des liens", () => {
  it("attendreExtraits est appelée une fois, et terminée avant la génération", async () => {
    let finir: (n: number) => void = () => undefined;
    h.attendre.mockImplementation(() => new Promise<number>((r) => (finir = r)));
    const fin = lancer();
    await vi.waitFor(() => expect(h.attendre).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(h.generate).not.toHaveBeenCalled();
    finir(3);
    await fin;
    expect(h.attendre).toHaveBeenCalledTimes(1);
    expect(h.generate).toHaveBeenCalledTimes(1);
  });

  it("attendreExtraits rejette : le job continue et l'incident est journalisé", async () => {
    h.attendre.mockRejectedValue(new Error("EXTRAITS_EN_PANNE"));
    await lancer();
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.warn).mock.calls.flat().join(" ")).toContain("EXTRAITS_EN_PANNE");
  });

  it("job annulé : sortie précoce, aucune attente", async () => {
    const trouver = h.prisma["contentGenJob"] as { findUnique: ReturnType<typeof vi.fn> };
    trouver.findUnique.mockResolvedValueOnce({ id: "job-1", status: "cancelled" });
    await lancer();
    expect(h.attendre).not.toHaveBeenCalled();
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("réglage éteint : aucune lecture en base, même résultat", async () => {
    const avecAttente = await resultat();
    expect(lecturesExtraits()).toHaveLength(0);
    h.attendre.mockImplementation(async () => 0);
    expect(await resultat()).toEqual(avecAttente);
    expect(avecAttente.generation).toHaveLength(1);
  });

  it("réglage allumé : les extraits sont lus en base avant la génération", async () => {
    vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", "true");
    await lancer();
    expect(lecturesExtraits()).toHaveLength(1);
    expect(h.lireConfig.mock.invocationCallOrder[0]!).toBeLessThan(
      h.generate.mock.invocationCallOrder[0]!,
    );
  });
});
