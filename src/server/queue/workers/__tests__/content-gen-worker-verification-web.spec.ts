// @vitest-environment node
/**
 * AUD-L5b-4 — la vérification web élargie est lancée par le worker, APRÈS la sauvegarde du
 * brouillon payé. Vrai passage dans le traitement du worker (même harnais que l'alerte de budget),
 * arrêté juste après par la recherche de photo. Aucun appel réseau.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: null as null | ((job: unknown, token?: string) => Promise<unknown>),
    ligne: {} as Record<string, unknown>,
    brouillons: [] as Array<Record<string, unknown>>,
    ordre: [] as string[],
  };
  const updateMany = vi.fn(async (a: { data: Record<string, unknown> }) => {
    const brut = a.data["outputJsonRaw"] as Record<string, unknown> | undefined;
    if (brut) {
      etat.brouillons.push(brut);
      etat.ordre.push("brouillon");
    }
    Object.assign(etat.ligne, a.data);
    return { count: 1 };
  });
  const findUnique = vi.fn(async () => etat.ligne);
  const prisma = new Proxy(
    { contentGenJob: { updateMany, findUnique, findFirst: async () => null } } as Record<
      string,
      unknown
    >,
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
    verifier: vi.fn(),
    assertPlafonds: vi.fn(),
    appeler: vi.fn(),
    solder: vi.fn(async () => undefined),
    cumul: vi.fn(async () => 0),
    cumulHorsVerification: vi.fn(async () => 0),
    logStep: vi.fn(async (..._a: unknown[]) => undefined),
    photo: vi.fn(async () => {
      throw new Error("ARRET_DU_TEST");
    }),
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
  logStep: h.logStep,
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", async (orig) => ({
  ...(await orig<object>()),
  coutCumuleJobUsd: h.cumul,
  coutHorsVerificationWebJobUsd: h.cumulHorsVerification,
  solderReservation: h.solder,
}));
vi.mock("@/server/content-gen/providers/blog-claude", async (orig) => ({
  ...(await orig<object>()),
  assertPlafondsClaude: h.assertPlafonds,
}));
vi.mock("@/server/content-gen/clients/claude-search", async (orig) => {
  const reel = await orig<typeof import("@/server/content-gen/clients/claude-search")>();
  return {
    ...reel,
    // Vrai client, seul l'appel HTTP est simulé.
    verifierAffirmationsAvecClaude: (
      args: Parameters<typeof reel.verifierAffirmationsAvecClaude>[0],
      deps: Parameters<typeof reel.verifierAffirmationsAvecClaude>[1],
    ) => reel.verifierAffirmationsAvecClaude(args, { ...deps, appeler: h.appeler }),
  };
});
vi.mock("@/server/content-gen/fact-check/verification-web-elargie", async (orig) => ({
  ...(await orig<object>()),
  verifierSortie: h.verifier,
}));
vi.mock("@/server/content-gen/queue/reecriture-fidele", async (orig) => ({
  ...(await orig<object>()),
  resoudrePhoto: h.photo,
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
vi.mock("@/server/content-gen/alertes-budget", () => ({
  signalerBlocageJour: vi.fn(async () => undefined),
  signalerSeuilJour: vi.fn(async () => undefined),
  leverBlocageJour: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/queue/plafond-jour", () => ({
  plafondJourUsdEffectif: async () => 15,
  depenseDuJourParisUsd: async () => 0,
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
  releaseKeywordLock: vi.fn(async () => undefined),
  KEYWORD_LOCK_TTL_SEC: 60,
}));
vi.mock("@/server/content-gen/lib/sujet-deja-publie", () => ({
  slugSujetDejaPris: async () => null,
}));
vi.mock("@/server/content-gen/lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<object>()),
  chargerMotsClesDejaVises: async () => ({ requetes: new Set(), titres: [], complet: true }),
}));

import { startContentGenWorker } from "../content-gen-worker";

const SORTIE = {
  title: "Sujet neuf",
  bodyHtml: "<p>Texte.</p>",
  bodyText: "Texte.",
  directAnswer: "Réponse.",
  faq: [],
  totalCostUsd: 0.2,
};
const NOTE = {
  statut: "complete",
  verdicts: [{ affirmation: "a", statut: "verifiee", note: "", sources: [] }],
  sources: [],
};

function lancer(outputJsonRaw: Record<string, unknown> | null = null) {
  const inputPayload = { primaryKeyword: "sujet neuf" };
  h.etat.ligne = {
    id: "job-1",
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
      id: "bull-1",
      name: "generate",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: "job-1", contentType: "guide_pilier", inputPayload },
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
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("CONTENU_VERIFICATION_WEB_ELARGIE", "true");
  vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
  h.etat.brouillons.length = 0;
  h.etat.ordre.length = 0;
  h.generate.mockResolvedValue(SORTIE);
  h.verifier.mockImplementation(async (sortie: typeof SORTIE) => {
    h.etat.ordre.push("verification");
    return { ...sortie, totalCostUsd: sortie.totalCostUsd + 0.5, verificationWeb: NOTE };
  });
  startContentGenWorker();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("worker — vérification web élargie (AUD-L5b-4)", () => {
  it("brouillon sauvé AVANT, puis resauvé avec la note et le coût compté une fois", async () => {
    await lancer();
    expect(h.etat.ordre).toEqual(["brouillon", "verification", "brouillon"]);
    expect(h.etat.brouillons[0]).not.toHaveProperty("verificationWeb");
    expect(h.etat.brouillons[1]).toMatchObject({ verificationWeb: NOTE, totalCostUsd: 0.7 });
    expect(h.cumulHorsVerification).toHaveBeenCalled();
    const deps = h.verifier.mock.calls[0]![2] as { tempsRestantMs: () => number };
    expect(deps.tempsRestantMs()).toBeGreaterThan(19 * 60_000);
    expect(deps.tempsRestantMs()).toBeLessThanOrEqual(20 * 60_000);
  });

  it("reprise d'un brouillon déjà noté : aucun nouvel appel", async () => {
    const { MARQUEUR_GENERATION_TERMINEE } =
      await import("@/server/content-gen/queue/reprise-et-budget");
    await lancer({ ...SORTIE, verificationWeb: NOTE, [MARQUEUR_GENERATION_TERMINEE]: true });
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.verifier).not.toHaveBeenCalled();
    expect(h.photo).toHaveBeenCalled();
  });

  it("erreur de la vérification : l'article est gardé et l'erreur journalisée", async () => {
    h.verifier.mockRejectedValue(new Error("module introuvable"));
    await lancer();
    expect(h.photo).toHaveBeenCalled();
    expect(h.logStep).toHaveBeenCalledWith(
      "job-1",
      "validation",
      expect.stringContaining("module introuvable"),
      expect.anything(),
    );
  });

  it("erreur levée : console.warn verification_web.abandon, sans note", async () => {
    h.verifier.mockRejectedValue(new Error("module introuvable"));
    await lancer();
    const warn = vi.mocked(console.warn).mock.calls.map((c) => String(c[0]));
    expect(warn).toContain(
      JSON.stringify({
        event: "verification_web.abandon",
        jobId: "job-1",
        raison: "module introuvable",
      }),
    );
    expect(h.etat.ligne["outputJsonRaw"]).not.toHaveProperty("verificationWeb");
    // Le job continue jusqu'à l'étape suivante (où le harnais l'arrête).
    expect(h.photo).toHaveBeenCalled();
  });

  it("vérification abandonnée après paiement : une reprise ne la relance pas", async () => {
    const { MARQUEUR_GENERATION_TERMINEE } =
      await import("@/server/content-gen/queue/reprise-et-budget");
    await lancer({
      ...SORTIE,
      verificationWebAbandonnee: "réseau",
      [MARQUEUR_GENERATION_TERMINEE]: true,
    });
    expect(h.verifier).not.toHaveBeenCalled();
    expect(h.photo).toHaveBeenCalled();
  });

  it("annulation : `estAnnule` lit le contrôle d'annulation du worker", async () => {
    const lus: boolean[] = [];
    h.verifier.mockImplementation(
      async (sortie: unknown, _c: unknown, deps: { estAnnule: () => Promise<boolean> }) => {
        lus.push(await deps.estAnnule());
        h.etat.ligne["status"] = "cancelled";
        lus.push(await deps.estAnnule());
        return sortie;
      },
    );
    await lancer();
    expect(lus).toEqual([false, true]);
  });

  it("éteint : ni vérification ni nouveau cumul", async () => {
    vi.stubEnv("CONTENU_VERIFICATION_WEB_ELARGIE", "");
    await lancer();
    expect(h.photo).toHaveBeenCalled();
    expect(h.verifier).not.toHaveBeenCalled();
    expect(h.cumulHorsVerification).not.toHaveBeenCalled();
    expect(h.cumul).toHaveBeenCalled();
    expect(h.etat.ordre).toEqual(["brouillon"]);
  });

  it("source : le premier `await sauvegarderBrouillon(` précède `verifierSortie(`", () => {
    const source = readFileSync(join(__dirname, "..", "content-gen-worker.ts"), "utf8");
    const brouillon = source.indexOf("await sauvegarderBrouillon(");
    const verification = source.indexOf("verifierSortie(");
    expect(brouillon).toBeGreaterThan(0);
    expect(verification).toBeGreaterThan(brouillon);
  });
});

describe("worker — plafond par contenu et reprise (AUD-L5b-5)", () => {
  /** 20 affirmations : deux lots. */
  const AVEC_FAITS = {
    ...SORTIE,
    bodyHtml: `<p>${Array.from({ length: 20 }, (_, i) => `Le secteur ${i + 1} compte ${i + 11} % d'entreprises.`).join(" ")}</p>`,
  };
  const reponse = {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          Array.from({ length: 12 }, (_, i) => ({ id: i + 1, statut: "non-verifiee" })),
        ),
      },
    ],
    stop_reason: "end_turn",
    usage: { input_tokens: 100, output_tokens: 100 },
  };

  beforeEach(async () => {
    const reel = await vi.importActual<
      typeof import("@/server/content-gen/fact-check/verification-web-elargie")
    >("@/server/content-gen/fact-check/verification-web-elargie");
    h.verifier.mockImplementation(reel.verifierSortie);
    h.generate.mockResolvedValue(AVEC_FAITS);
    h.appeler.mockResolvedValue(reponse);
    // Petit registre en mémoire : un lot déjà réservé n'est pas repayé (AUD-L5b-6).
    const registre: number[] = [];
    h.assertPlafonds.mockImplementation(async (...args: unknown[]) => {
      const { lot } = args[6] as { lot: number };
      if (registre.length > lot) {
        throw Object.assign(new Error("Vérification web déjà payée pour ce contenu"), {
          code: "verification_deja_payee",
          chiffres: { cumulUsd: registre.length * 0.5 },
        });
      }
      registre.push(lot);
      return {
        model: "claude-sonnet-5-5",
        reservation: { id: "R1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
        coutReserveUsd: 0.5,
      };
    });
  });

  it("assertPlafondsClaude, plafond 3 $, AVANT chaque lot", async () => {
    await lancer();
    expect(h.assertPlafonds).toHaveBeenCalledTimes(2);
    expect(h.appeler).toHaveBeenCalledTimes(2);
    for (const [lot, appel] of h.assertPlafonds.mock.calls.entries()) {
      expect(appel[6]).toEqual({ plafondJobUsd: 3, lot });
    }
    const reserves = h.assertPlafonds.mock.invocationCallOrder;
    const appels = h.appeler.mock.invocationCallOrder;
    expect(reserves[0]!).toBeLessThan(appels[0]!);
    expect(reserves[1]!).toBeGreaterThan(appels[0]!);
    expect(reserves[1]!).toBeLessThan(appels[1]!);
  });

  it("plafond refusé : le client de recherche n'est pas appelé, l'article continue", async () => {
    h.assertPlafonds.mockRejectedValue(
      Object.assign(new Error("Plafond du job atteint"), { code: "plafond_job" }),
    );
    await lancer();
    expect(h.appeler).not.toHaveBeenCalled();
    expect(h.photo).toHaveBeenCalled();
    expect(h.etat.ligne["outputJsonRaw"]).toMatchObject({
      verificationWeb: { statut: "impossible" },
    });
  });

  const marqueur = async () =>
    (await import("@/server/content-gen/queue/reprise-et-budget")).MARQUEUR_GENERATION_TERMINEE;
  const derniereSortie = () => h.etat.brouillons.at(-1);
  /** En réécriture rien n'est sauvé en route : un arrêt sur le plafond du jour écrit la sortie. */
  const arreterSurPlafondJour = () =>
    h.photo.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Plafond du jour"), {
        name: "BlogClaudeRefusError",
        code: "plafond_jour",
      });
    });

  it("arrêt entre le paiement et la sauvegarde : la reprise ne repaie pas", async () => {
    // État laissé par le processus arrêté : brouillon sauvé avant la vérification, sans note.
    const brouillon = { ...AVEC_FAITS, [await marqueur()]: true };
    await lancer(brouillon);
    expect(h.appeler).toHaveBeenCalledTimes(2);
    h.appeler.mockClear();
    h.photo.mockClear();
    await lancer(brouillon);
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.appeler).not.toHaveBeenCalled();
    expect(derniereSortie()).toMatchObject({ verificationWeb: { statut: "impossible" } });
    // Le coût payé puis perdu (registre : 2 lots à 0,50 $) reste compté dans le contenu.
    expect(derniereSortie()?.["totalCostUsd"]).toBeCloseTo(0.2 + 1);
    expect(h.photo).toHaveBeenCalled();
  });

  it("sauvegarde de la note en échec : le rejeu ne repaie pas", async () => {
    const normal = h.prisma["contentGenJob"] as { updateMany: ReturnType<typeof vi.fn> };
    const ecrire = normal.updateMany.getMockImplementation()!;
    normal.updateMany.mockImplementation(async (a: { data: Record<string, unknown> }) => {
      const brut = a.data["outputJsonRaw"] as Record<string, unknown> | undefined;
      if (brut?.["verificationWeb"]) throw new Error("base indisponible");
      return ecrire(a);
    });
    try {
      await lancer();
      expect(h.appeler).toHaveBeenCalledTimes(2);
      expect(h.etat.brouillons.some((b) => "verificationWeb" in b)).toBe(false);
    } finally {
      normal.updateMany.mockImplementation(ecrire);
    }
    h.appeler.mockClear();
    await lancer({ ...AVEC_FAITS, [await marqueur()]: true });
    expect(h.appeler).not.toHaveBeenCalled();
  });

  it("réécriture d'un article déjà noté : aucun appel, note gardée avec `texteReecrit`", async () => {
    arreterSurPlafondJour();
    await lancer({ ...SORTIE, judgeIssues: "à reprendre", verificationWeb: NOTE });
    expect(h.generate).toHaveBeenCalled();
    expect(h.assertPlafonds).not.toHaveBeenCalled();
    expect(h.appeler).not.toHaveBeenCalled();
    expect(derniereSortie()).toMatchObject({ verificationWeb: { ...NOTE, texteReecrit: true } });
  });

  it("note impossible jamais payée puis réécriture : la vérification a lieu", async () => {
    const impossible = {
      statut: "impossible",
      raison: "Plafond du jour",
      verdicts: [],
      sources: [],
    };
    await lancer({ ...SORTIE, judgeIssues: "à reprendre", verificationWeb: impossible });
    expect(h.appeler).toHaveBeenCalledTimes(2);
  });

  it("relance qui régénère, refusée par le registre : l'ancienne note est gardée", async () => {
    await lancer();
    h.appeler.mockClear();
    await lancer({ ...SORTIE, verificationWeb: NOTE });
    expect(h.appeler).not.toHaveBeenCalled();
    expect(derniereSortie()).toMatchObject({ verificationWeb: { ...NOTE, texteReecrit: true } });
  });

  it("lot 0 déjà payé, lot 1 jamais tenté : seul le lot 1 est vérifié", async () => {
    h.assertPlafonds.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Vérification web déjà payée pour ce contenu"), {
        code: "verification_deja_payee",
        chiffres: { cumulUsd: 0.5 },
      });
    });
    await lancer();
    expect(h.appeler).toHaveBeenCalledTimes(1);
    const note = derniereSortie()?.["verificationWeb"] as {
      statut: string;
      raison: string;
      verdicts: unknown[];
    };
    expect(note.statut).toBe("partielle");
    expect(note.raison).toContain("déjà payée");
    expect(note.verdicts.length).toBeGreaterThan(0);
  });

  it("réécriture rejouée après paiement : aucun second appel", async () => {
    await lancer({ ...SORTIE, judgeIssues: "à reprendre" });
    expect(h.appeler).toHaveBeenCalledTimes(2);
    h.appeler.mockClear();
    await lancer({ ...SORTIE, judgeIssues: "à reprendre" });
    expect(h.appeler).not.toHaveBeenCalled();
  });

  it("éteint : ni appel, ni note reportée, même si l'ancien texte en porte une", async () => {
    vi.stubEnv("CONTENU_VERIFICATION_WEB_ELARGIE", "");
    vi.stubEnv("CONTENU_CHIFFRE_DANS_EXTRAIT", "");
    arreterSurPlafondJour();
    await lancer({ ...SORTIE, judgeIssues: "à reprendre", verificationWeb: NOTE });
    expect(h.generate).toHaveBeenCalled();
    expect(h.assertPlafonds).not.toHaveBeenCalled();
    expect(h.appeler).not.toHaveBeenCalled();
    expect(derniereSortie()).toBeDefined();
    expect(derniereSortie()).not.toHaveProperty("verificationWeb");
    expect(h.cumulHorsVerification).not.toHaveBeenCalled();
  });
});
