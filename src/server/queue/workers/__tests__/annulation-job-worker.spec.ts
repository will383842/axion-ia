/**
 * Un job annulé s'arrête et reste annulé (worker de génération).
 *
 * Le vrai `processJob` tourne sur une fausse base qui applique les conditions de `updateMany`
 * (jeton `startedAt`, statut ≠ `cancelled`) : l'annulation et la relance se jouent comme en base.
 * Aucune donnée réelle : identifiants et mots-clés de test.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown> & {
    status: string;
    startedAt: Date | null;
    errorMessage: string | null;
    costUsd: number | null;
  };
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    ligne: null as Ligne | null,
    ecritures: [] as Array<{
      where: Record<string, unknown>;
      data: Record<string, unknown>;
      ok: boolean;
    }>,
    appelsGenerateur: 0,
    registre: 0.5,
    surTemplate: undefined as undefined | (() => Promise<void>),
    surGenerateur: (async () => undefined) as () => Promise<unknown>,
    reporter: vi.fn(),
  };
  const memeDate = (a: unknown, b: unknown) =>
    (a instanceof Date ? a.getTime() : (a ?? null)) ===
    (b instanceof Date ? b.getTime() : (b ?? null));
  const correspond = (where: Record<string, unknown>) => {
    const l = etat.ligne;
    if (!l || where["id"] !== "job-1") return false;
    if ("startedAt" in where && !memeDate(l.startedAt, where["startedAt"])) return false;
    const st = where["status"];
    if (typeof st === "string" && l.status !== st) return false;
    if (st && typeof st === "object") {
      const o = st as { not?: string; in?: string[] };
      if (o.not !== undefined && l.status === o.not) return false;
      if (o.in && !o.in.includes(l.status)) return false;
    }
    return true;
  };
  const appliquer = (data: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && !(v instanceof Date) && "increment" in (v as object))
        continue;
      (etat.ligne as Record<string, unknown>)[k] = v;
    }
  };
  const updateMany = vi.fn(
    async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const ok = correspond(a.where);
      etat.ecritures.push({ where: a.where, data: a.data, ok });
      if (ok) appliquer(a.data);
      return { count: ok ? 1 : 0 };
    },
  );
  const prisma = {
    contentGenJob: {
      findUnique: vi.fn(async () => (etat.ligne ? { ...etat.ligne } : null)),
      update: vi.fn(async (a: { data: Record<string, unknown> }) => {
        appliquer(a.data);
        return {};
      }),
      updateMany,
    },
    reviewQueue: {
      create: vi.fn(async () => ({})),
      upsert: vi.fn(async () => ({ id: "rq-1" })),
      updateMany: vi.fn(async () => ({ count: 0 })),
      findUnique: vi.fn(async () => null),
      count: vi.fn(async () => 0),
    },
    coverageCampaign: { findUnique: vi.fn(async () => null) },
    $queryRaw: vi.fn(async () => [{ total: 0 }]),
  };
  const defauts = new Proxy(prisma as Record<string, unknown>, {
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
  });
  const article = {
    title: "Titre de test",
    metaTitle: "Méta titre",
    metaDescription: "Méta description",
    slug: "titre-de-test",
    directAnswer: "Réponse directe. ".repeat(12),
    bodyHtml: "<h2>Un</h2><p>Corps de test.</p>",
    bodyText: "Corps de test.",
    faq: [],
    tags: [],
    indexationTier: "tier_2",
    qualityScore: 90,
    seoScore: 90,
    readabilityScore: 90,
    wordCount: 900,
    readingTimeMinutes: 4,
    totalTokens: 100,
    totalCostUsd: 0.5,
    citations: [],
  };
  const appelsAval = {
    ensureDirectAnswer: vi.fn(async () => ({ repaired: false, directAnswer: "", costUsd: 0 })),
    selectHeroImage: vi.fn(async () => null),
    sendTelegramAlert: vi.fn(),
  };
  return { etat, prisma: defauts as unknown as typeof prisma, updateMany, article, appelsAval };
});

vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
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
  class DelayedError extends Error {
    constructor() {
      super("DelayedError");
      this.name = "DelayedError";
    }
  }
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/template-resolver", () => ({
  resolveTemplateOverride: async () => {
    await h.etat.surTemplate?.();
    return null;
  },
}));
vi.mock("@/server/content-gen/lib/keyword-lock", () => ({
  acquireKeywordLock: vi.fn(async () => true),
  releaseKeywordLock: vi.fn(async () => undefined),
  KEYWORD_LOCK_TTL_SEC: 1800,
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => h.etat.registre,
}));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({
    generate: vi.fn(async () => {
      h.etat.appelsGenerateur += 1;
      await h.etat.surGenerateur();
      return { ...h.article };
    }),
  }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));
vi.mock("@/server/qualiopi/config/financing", () => ({ financementPublicCitable: () => false }));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
  alertReportsMax: vi.fn(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("./../content-quality-improver-worker", () => ({ addQualityLoopSpend: vi.fn() }));
vi.mock("@/server/content-gen/images/select-hero-image", () => ({
  selectHeroImage: h.appelsAval.selectHeroImage,
}));
vi.mock("@/server/content-gen/shared/ensure-direct-answer", () => ({
  ensureDirectAnswer: h.appelsAval.ensureDirectAnswer,
}));
vi.mock("../lib-report-borne", () => ({
  reporterBorne: (...a: unknown[]) => {
    h.etat.reporter(...a);
    return Promise.resolve();
  },
}));

import { inscrireCoutJobAnnule, startContentGenWorker } from "../content-gen-worker";
import { acquireKeywordLock, releaseKeywordLock } from "@/server/content-gen/lib/keyword-lock";
import { addQualityLoopSpend } from "../content-quality-improver-worker";

const ENV = { ...process.env };
const DEBUT = new Date("2026-01-01T10:00:00Z");

function lancer() {
  startContentGenWorker();
  const proc = h.etat.processeur;
  if (!proc) throw new Error("processeur non capturé");
  return proc({
    data: {
      contentGenJobId: "job-1",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload: { primaryKeyword: "ia pme" },
    },
    attemptsMade: 0,
    opts: { attempts: 3 },
    updateData: vi.fn(),
    moveToDelayed: vi.fn(),
  });
}

function annuler() {
  Object.assign(h.etat.ligne!, {
    status: "cancelled",
    errorMessage: "Annulé manuellement par admin",
  });
}
const ecritures = () => h.etat.ecritures.filter((e) => e.ok).map((e) => e.data);
const statutsEcrits = () =>
  ecritures()
    .map((d) => d["status"])
    .filter(Boolean);

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.ecritures.length = 0;
  h.etat.appelsGenerateur = 0;
  h.etat.registre = 0.5;
  h.etat.surTemplate = undefined;
  h.etat.surGenerateur = async () => undefined;
  h.etat.ligne = {
    id: "job-1",
    status: "queued",
    startedAt: null,
    errorMessage: null,
    costUsd: null,
    campaignId: null,
    templateId: null,
    idempotencyKey: "cle-test",
    createdBy: "test",
    inputPayload: { primaryKeyword: "ia pme" },
    outputJsonRaw: null,
    anchorVilleSlug: null,
    anchorDepartementCode: null,
    anchorRegionSlug: null,
    targetAudienceSize: null,
    targetAudienceOrganisation: null,
    correlationId: null,
    qualityImprovementAttempts: 0,
  };
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
  delete process.env["CONTENT_EQUIPE_EDITORIALE"];
});
afterEach(() => {
  process.env = { ...ENV };
});

describe("un job annulé s'arrête et reste annulé", () => {
  it("1. entrée orpheline d'un job annulé : ni `running`, ni appel", async () => {
    annuler();
    await lancer();
    expect(statutsEcrits()).toEqual([]);
    expect(h.etat.appelsGenerateur).toBe(0);
    expect(h.etat.ligne!.status).toBe("cancelled");
  });

  it("2. annulation pendant `generate` : aucun appel suivant, statut et message intacts, coût inscrit, verrou libéré, promesse résolue", async () => {
    h.etat.surGenerateur = async () => {
      annuler();
    };
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.etat.appelsGenerateur).toBe(1);
    expect(h.etat.ligne!.status).toBe("cancelled");
    expect(h.etat.ligne!.errorMessage).toBe("Annulé manuellement par admin");
    expect(h.etat.ligne!.costUsd).toBe(0.5);
    expect(releaseKeywordLock).toHaveBeenCalled();
    expect(h.appelsAval.ensureDirectAnswer).not.toHaveBeenCalled();
    expect(h.appelsAval.selectHeroImage).not.toHaveBeenCalled();
  });

  it("3. annulation juste avant l'écriture finale : ni fiche ni publication", async () => {
    // L'annulation tombe pendant le dernier appel avant l'écriture finale (image).
    h.appelsAval.selectHeroImage.mockImplementationOnce(async () => {
      annuler();
      return null;
    });
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.prisma.reviewQueue.create).not.toHaveBeenCalled();
    expect(h.prisma.reviewQueue.upsert).not.toHaveBeenCalled();
    expect(statutsEcrits().filter((s) => s !== "running")).toEqual([]);
    expect(h.etat.ligne!.status).toBe("cancelled");
  });

  it("4. erreur fournisseur après annulation : ni `failed` ni alerte", async () => {
    h.etat.surGenerateur = async () => {
      annuler();
      throw new Error("fournisseur indisponible");
    };
    await expect(lancer()).resolves.toBeUndefined();
    expect(statutsEcrits()).not.toContain("failed");
    expect(h.etat.ligne!.status).toBe("cancelled");
    expect(h.etat.ligne!.errorMessage).toBe("Annulé manuellement par admin");
  });

  it("5. plafond Claude après annulation : ni `queued` ni report", async () => {
    h.etat.surGenerateur = async () => {
      annuler();
      throw Object.assign(new Error("plafond du jour"), {
        name: "BlogClaudeRefusError",
        code: "plafond_jour",
      });
    };
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.etat.reporter).not.toHaveBeenCalled();
    expect(statutsEcrits()).not.toContain("queued");
    expect(h.etat.ligne!.status).toBe("cancelled");
  });

  it("6. relance pendant l'ancienne exécution : l'ancienne n'écrit rien et ne libère rien", async () => {
    h.etat.surGenerateur = async () => {
      // Relance : statut `queued`, jeton remis à `null` (requeueContentGenJob).
      Object.assign(h.etat.ligne!, { status: "queued", startedAt: null, errorMessage: null });
      throw new Error("erreur de l'ancienne exécution");
    };
    const avant = h.etat.ecritures.length;
    await expect(lancer()).resolves.toBeUndefined();
    const apresRelance = h.etat.ecritures.slice(avant).filter((e) => e.ok);
    // Seule la prise (`running`) a écrit ; rien après la relance.
    expect(apresRelance.map((e) => e.data["status"])).toEqual(["running"]);
    expect(h.etat.ligne!.status).toBe("queued");
    expect(h.etat.ligne!.startedAt).toBeNull();
    expect(releaseKeywordLock).not.toHaveBeenCalled();
  });

  it.each(["published", "approved", "publishing", "needs_review"])(
    "15. entrée orpheline d'un job « %s » : le jeton n'est pas pris, rien n'est payé ni écrit",
    async (statut) => {
      Object.assign(h.etat.ligne!, { status: statut, startedAt: DEBUT });
      await expect(lancer()).resolves.toBeUndefined();
      expect(statutsEcrits()).toEqual([]);
      expect(h.etat.appelsGenerateur).toBe(0);
      expect(h.etat.ligne!.status).toBe(statut);
    },
  );

  it("16. annulation + erreur entre la prise du verrou du mot-clé et son enregistrement : le verrou est rendu", async () => {
    vi.mocked(acquireKeywordLock).mockImplementationOnce(async () => {
      annuler();
      return true;
    });
    // Erreur avant l'assignation de `relacherVerrouMotCle` (résolution du gabarit).
    h.etat.surTemplate = async () => {
      throw new Error("panne de lecture du gabarit");
    };
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.etat.appelsGenerateur).toBe(0);
    expect(releaseKeywordLock).toHaveBeenCalledWith("ia pme", "job-1");
  });

  it("17. régénération annulée hors équipe : la dépense de CETTE exécution est versée au compteur, une fois", async () => {
    // Régénération de la boucle qualité : `judgeIssues` dans la sortie précédente.
    Object.assign(h.etat.ligne!, {
      status: "quality_improving",
      startedAt: DEBUT,
      outputJsonRaw: { judgeIssues: "points à corriger" },
    });
    h.etat.registre = 0.2; // déjà dépensé par les passes précédentes
    h.etat.surGenerateur = async () => {
      h.etat.registre = 0.6; // cette exécution : 0,40 $
      annuler();
    };
    await expect(lancer()).resolves.toBeUndefined();
    expect(addQualityLoopSpend).toHaveBeenCalledTimes(1);
    const delta = vi.mocked(addQualityLoopSpend).mock.calls[0]![0];
    expect(delta).toBeCloseTo(0.4, 6);
  });

  it("17bis. génération ordinaire annulée : rien n'est versé au compteur de la boucle", async () => {
    h.etat.surGenerateur = async () => {
      h.etat.registre = 0.9;
      annuler();
    };
    await expect(lancer()).resolves.toBeUndefined();
    expect(addQualityLoopSpend).not.toHaveBeenCalled();
  });

  it("17ter. régénération qui ÉCHOUE : la dépense de CETTE exécution est versée au compteur, une fois", async () => {
    Object.assign(h.etat.ligne!, {
      status: "quality_improving",
      startedAt: DEBUT,
      outputJsonRaw: { judgeIssues: "points à corriger" },
    });
    h.etat.registre = 0.2;
    h.etat.surGenerateur = async () => {
      h.etat.registre = 0.6;
      throw new Error("erreur ordinaire");
    };
    await expect(lancer()).rejects.toThrow("erreur ordinaire");
    expect(h.etat.ligne!.status).toBe("failed");
    expect(addQualityLoopSpend).toHaveBeenCalledTimes(1);
    expect(vi.mocked(addQualityLoopSpend).mock.calls[0]![0]).toBeCloseTo(0.4, 6);
  });

  it("17quinquies. régénération au délai dépassé : la dépense de CETTE exécution est versée au compteur, une seule fois", async () => {
    Object.assign(h.etat.ligne!, {
      status: "quality_improving",
      startedAt: DEBUT,
      outputJsonRaw: { judgeIssues: "points à corriger" },
    });
    h.etat.registre = 0.2;
    process.env["CONTENT_GEN_JOB_TIMEOUT_MS"] = "60000";
    vi.useFakeTimers();
    try {
      h.etat.surGenerateur = async () => {
        h.etat.registre = 0.6; // cette exécution : 0,40 $
        await vi.advanceTimersByTimeAsync(61_000); // le délai du job tombe
        throw new Error("travail abandonné");
      };
      const fin = lancer();
      const verdict = expect(fin).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(120_000);
      await verdict;
    } finally {
      vi.useRealTimers();
    }
    expect(addQualityLoopSpend).toHaveBeenCalledTimes(1);
    expect(vi.mocked(addQualityLoopSpend).mock.calls[0]![0]).toBeCloseTo(0.4, 6);
  });

  it("17quater. génération ordinaire qui échoue : rien n'est versé au compteur de la boucle", async () => {
    h.etat.surGenerateur = async () => {
      h.etat.registre = 0.9;
      throw new Error("erreur ordinaire");
    };
    await expect(lancer()).rejects.toThrow("erreur ordinaire");
    expect(addQualityLoopSpend).not.toHaveBeenCalled();
  });

  describe("coût d'un job annulé (sortie sans écriture de la chaîne)", () => {
    it("annulé, même jeton : le coût du registre est inscrit", async () => {
      Object.assign(h.etat.ligne!, { status: "cancelled", startedAt: DEBUT });
      await inscrireCoutJobAnnule("job-1", DEBUT);
      expect(h.etat.ligne!.costUsd).toBe(0.5);
    });
    it("relancé (statut queued, jeton remis à null) : rien n'est écrit", async () => {
      Object.assign(h.etat.ligne!, { status: "queued", startedAt: null });
      await inscrireCoutJobAnnule("job-1", DEBUT);
      expect(h.etat.ligne!.costUsd).toBeNull();
    });
    it("annulé puis relancé et ré-annulé (autre jeton) : le coût de la nouvelle exécution n'est pas touché", async () => {
      Object.assign(h.etat.ligne!, {
        status: "cancelled",
        startedAt: new Date("2026-02-02T00:00:00Z"),
      });
      await inscrireCoutJobAnnule("job-1", DEBUT);
      expect(h.etat.ligne!.costUsd).toBeNull();
    });
  });

  it("non-régression : une erreur sans annulation passe toujours en `failed`", async () => {
    h.etat.surGenerateur = async () => {
      throw new Error("erreur ordinaire");
    };
    await expect(lancer()).rejects.toThrow("erreur ordinaire");
    expect(h.etat.ligne!.status).toBe("failed");
  });

  it("non-régression : un nouvel essai depuis `failed` repart (jeton lu à l'entrée)", async () => {
    Object.assign(h.etat.ligne!, { status: "failed", startedAt: DEBUT });
    h.etat.surGenerateur = async () => {
      throw new Error("encore");
    };
    await expect(lancer()).rejects.toThrow("encore");
    expect(statutsEcrits()[0]).toBe("running");
    expect(h.etat.ligne!.status).toBe("failed");
  });

  it("échec d'une régénération humaine : la fiche needs_edits revient à la relecture", async () => {
    h.etat.surGenerateur = async () => {
      throw new Error("erreur ordinaire");
    };
    await expect(lancer()).rejects.toThrow("erreur ordinaire");
    expect(h.etat.ligne!.status).toBe("failed");
    expect(h.prisma.reviewQueue.updateMany).toHaveBeenCalledWith({
      where: { jobId: "job-1", status: "needs_edits" },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
  });

  it.each([
    ["annulé", { status: "cancelled", errorMessage: "Annulé manuellement par admin" }],
    ["relancé", { status: "queued", startedAt: null, errorMessage: null }],
  ])(
    "échec mais job %s entre-temps : la fiche de relecture n'est pas touchée",
    async (_nom, etat) => {
      h.etat.surGenerateur = async () => {
        Object.assign(h.etat.ligne!, etat);
        throw new Error("fournisseur indisponible");
      };
      await expect(lancer()).resolves.toBeUndefined();
      expect(statutsEcrits()).not.toContain("failed");
      expect(h.prisma.reviewQueue.updateMany).not.toHaveBeenCalled();
    },
  );
});
