/**
 * Défauts 7, 10 et 13 du parcours du 30/12, sur le vrai worker d'écriture : titre reporté gardé en
 * attente quand le plan est éteint, une seule exécution par contenu, coût de toutes les passes.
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
  const registre = vi.fn(async () => 0.39);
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
  return { etat, registre, updateMany, prendre, rendre, reserver, generer, dedup, bloque, prisma };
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
vi.mock("@/server/content-gen/providers/blog-claude-ledger", async (vrai) => ({
  ...(await vrai<Record<string, unknown>>()),
  coutCumuleJobUsd: h.registre,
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
  checkOutlineDedup: async () => ({ passed: true }),
  computeOutlineSimhash: () => null,
  computeTopicFingerprint: () => null,
  levenshteinSimilarity: () => 0,
}));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({ generate: h.generer }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));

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
const SORTIE = {
  title: "Titre d'essai",
  slug: "titre-d-essai",
  metaTitle: "Titre d'essai",
  metaDescription: "Une description d'essai.",
  directAnswer: "Une réponse.",
  bodyHtml: "<h2>Partie</h2><p>Un texte d'essai.</p>",
  faq: [],
  bodyText: "Un texte d'essai.",
  tags: [],
  citations: [],
  wordCount: 4,
  readingTimeMinutes: 1,
  indexationTier: "tier_2_noindex_follow",
  qualityScore: 80,
  seoScore: 80,
  readabilityScore: 80,
  totalCostUsd: 0.25,
  totalTokens: 100,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  process.env["REDIS_URL"] = "redis://localhost:6379";
  h.generer.mockImplementation(async () => {
    throw new Error("fournisseur en panne");
  });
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

describe("worker : titre reporté, plan éteint (défaut 7)", () => {
  it.each([
    "chaine_reportee: fournisseur momentanément indisponible : HTTP 529",
    "report_plafond_jour: 1",
  ])("reste en attente : ni ancien générateur, ni argent, ni écriture (%s)", async (motif) => {
    vi.stubEnv("CONTENT_PLAN_365", "");
    h.etat.job["inputPayload"] = { plan365: { id: "C575" } };
    h.etat.job["errorMessage"] = motif;
    await expect(lancer()).rejects.toThrow();
    expect(moveToDelayed).toHaveBeenCalled();
    expect(h.generer).not.toHaveBeenCalled();
    expect(h.reserver).not.toHaveBeenCalled();
    expect(h.prendre).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});

describe("worker : même contenu sous deux tâches (défaut 10)", () => {
  it("la seconde est repoussée : un seul appel payant", async () => {
    let finir: (e: Error) => void = () => undefined;
    h.generer.mockImplementation(() => new Promise<never>((_ok, ko) => (finir = ko)));
    startContentGenWorker();
    const tache = (id: string) =>
      h.etat.processeur!({
        id,
        name: "generate",
        attemptsMade: 0,
        opts: { attempts: 3 },
        moveToDelayed,
        updateData,
        data: {
          contentGenJobId: "job-1",
          contentType: "blog_article",
          inputPayload: { primaryKeyword: "mot" },
        },
      });
    const premiere = tache("gen-job-1");
    premiere.catch(() => undefined);
    await vi.waitFor(() => expect(h.generer).toHaveBeenCalledTimes(1), { timeout: 10_000 });
    await expect(tache("autre-identifiant")).rejects.toThrow();
    expect(moveToDelayed).toHaveBeenCalledTimes(1);
    expect(h.generer).toHaveBeenCalledTimes(1);
    finir(new Error("fin de l'essai"));
    await expect(premiere).rejects.toThrow();
  });
});

describe("worker : réussite (défaut 13)", () => {
  it("efface l'ancien motif et additionne toutes les passes dans le coût", async () => {
    h.etat.job["errorMessage"] = "report_plafond_jour: 1";
    h.generer.mockImplementation(async () => SORTIE as never);
    await lancer().catch(() => undefined);
    const finale = h.updateMany.mock.calls
      .map((c) => (c[0] as { data: Record<string, unknown> }).data)
      .find((d) => "outputJsonRaw" in d && "qualityScore" in d);
    expect(finale).toBeDefined();
    expect(finale!["errorMessage"]).toBeNull();
    expect(finale!["costUsd"]).toBeCloseTo(0.39, 6);
  });
});
