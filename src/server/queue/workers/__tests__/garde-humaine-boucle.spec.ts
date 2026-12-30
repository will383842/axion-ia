/**
 * Garde humaine de la boucle qualité : un verdict « publish » n'approuve ni ne publie jamais une
 * fiche en attente, refusée ou à corriger, ni un job marqué « annulé par un humain puis relancé ».
 * Fausse base à état (fiche de relecture incluse) ; identifiants de test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    ligne: null as null | Record<string, unknown>,
    fiche: null as null | Record<string, unknown>,
    apresLecture: null as null | (() => void),
    depenseMois: 0,
    /** Plan 365 : conditions avant porte réunies, et réglages de la console (verdict réel du juge). */
    plan365: false,
    politiques: {} as Record<string, unknown>,
  };
  const correspond = (w: Record<string, unknown>) => {
    const l = etat.ligne!;
    if (w["id"] !== l["id"]) return false;
    if ("status" in w && w["status"] !== l["status"]) return false;
    if ("startedAt" in w && String(w["startedAt"]) !== String(l["startedAt"])) return false;
    if (
      "qualityImprovementAttempts" in w &&
      w["qualityImprovementAttempts"] !== l["qualityImprovementAttempts"]
    )
      return false;
    return true;
  };
  const updateMany = vi.fn(
    async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      if (!correspond(a.where)) return { count: 0 };
      for (const [k, v] of Object.entries(a.data)) {
        if (v && typeof v === "object" && "increment" in (v as object)) {
          etat.ligne![k] = (etat.ligne![k] as number) + 1;
        } else etat.ligne![k] = v;
      }
      return { count: 1 };
    },
  );
  const prisma = {
    contentGenJob: {
      findUnique: vi.fn(async () => ({ ...etat.ligne })),
      updateMany,
    },
    reviewQueue: {
      findUnique: vi.fn(async () => {
        const f = etat.fiche ? { ...etat.fiche } : null;
        etat.apresLecture?.();
        return f;
      }),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (etat.fiche) throw Object.assign(new Error("unique"), { code: "P2002" });
        etat.fiche = { id: "rq-1", ...a.data };
        return { id: "rq-1" };
      }),
      upsert: vi.fn(async (a: { create: Record<string, unknown> }) => {
        if (!etat.fiche) etat.fiche = { id: "rq-1", ...a.create };
        return { id: "rq-1" };
      }),
      updateMany: vi.fn(
        async (a: {
          where: { status?: string | { in: string[] }; reviewedAt?: { lt: Date } };
          data: Record<string, unknown>;
        }) => {
          const st = a.where.status;
          const statutOk =
            typeof st === "object" && st !== null
              ? st.in.includes(String(etat.fiche?.["status"]))
              : etat.fiche?.["status"] === st;
          const avant = a.where.reviewedAt?.lt;
          const dateOk =
            !avant ||
            (etat.fiche?.["reviewedAt"] instanceof Date && etat.fiche["reviewedAt"] < avant);
          if (!etat.fiche || !statutOk || !dateOk) return { count: 0 };
          Object.assign(etat.fiche, a.data);
          return { count: 1 };
        },
      ),
    },
    costLedger: { aggregate: vi.fn(async () => ({ _sum: { costUsd: 0 } })) },
    coverageCampaign: { findUnique: vi.fn(async () => null) },
  };
  return {
    etat,
    prisma,
    reviewArticle: vi.fn<(...a: unknown[]) => unknown>(),
    queueAdd: vi.fn(async () => ({})),
    enqueuePublish: vi.fn(async (..._a: unknown[]) => undefined),
    signalerBudget: vi.fn(async (..._a: unknown[]) => "envoye"),
    leverBudget: vi.fn(async (..._a: unknown[]) => false),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/alertes-budget", () => ({
  signalerBudget: (...a: unknown[]) => h.signalerBudget(...a),
  leverBudget: (...a: unknown[]) => h.leverBudget(...a),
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
    add(...a: unknown[]) {
      return (h.queueAdd as (...x: unknown[]) => unknown)(...a);
    }
  }
  class UnrecoverableError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError: class extends Error {} };
});
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
  persistContentGenConfig: vi.fn(async () => undefined),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (cle: string, def: unknown) => {
    if (cle === "quality_loop") {
      return { ...(def as object), enabled: true, monthlyBudgetCapUsd: 1000, maxAttemptsAuto: 3 };
    }
    // C33 — dépense du mois de la boucle, réglable par test (0 par défaut).
    if (cle === "quality_loop_month_spent" && h.etat.depenseMois > 0) {
      return { usd: h.etat.depenseMois, month: (def as { month: string }).month };
    }
    if (cle === "policies") return h.etat.politiques;
    return def;
  },
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/reviewer/llm-judge", () => ({
  reviewArticle: (...a: unknown[]) => h.reviewArticle(...a),
  formatJudgeFeedback: () => "retours du juge",
  JUDGE_THRESHOLDS: { PUBLISH_MIN: 8.5, IMPROVE_MIN: 6 },
}));
vi.mock("@/server/content-gen/publication/enfiler-publication", () => ({
  enqueuePublish: (...a: unknown[]) => h.enqueuePublish(...a),
}));
vi.mock("@/server/content-gen/queue/job-options", () => ({ CONTENT_GEN_JOB_OPTIONS: {} }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => undefined) }));
vi.mock("./../lib-pause-coupe-circuit", () => ({ reporterPourCoupeCircuit: vi.fn() }));
vi.mock("@/server/content-gen/quality/judge-outcome", async (original) => {
  const reel = await original<typeof import("@/server/content-gen/quality/judge-outcome")>();
  return {
    resolveJudgeOutcome: (e: Parameters<typeof reel.resolveJudgeOutcome>[0]) =>
      h.etat.plan365
        ? reel.resolveJudgeOutcome(e)
        : e.verdict === "publish"
          ? "approved"
          : "quality_improving",
  };
});
vi.mock("@/server/content-gen/quality/relecture-journee-ia", () => ({
  statutApresJugeJourneeIA: (issue: string) => issue,
}));
vi.mock("@/server/content-gen/plan-365/publication-auto", () => ({
  verifierConditionsAvantPorte: () => ({ autorise: h.etat.plan365 }),
}));

import { startQualityImproverWorker } from "../content-quality-improver-worker";

const DEBUT = new Date("2026-01-01T10:00:00Z");
function lancer() {
  startQualityImproverWorker();
  return h.etat.processeur!({ data: { contentGenJobId: "job-1", previousScore: 50 } });
}
const juge = (verdict: string) => ({
  verdict,
  globalScore: 9,
  dimensions: {},
  issues: [],
  coutUsd: 0,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.fiche = null;
  h.etat.apresLecture = null;
  h.etat.depenseMois = 0;
  h.etat.plan365 = false;
  h.etat.politiques = {};
  h.etat.ligne = {
    id: "job-1",
    status: "quality_improving",
    startedAt: DEBUT,
    qualityImprovementAttempts: 0,
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: { primaryKeyword: "ia pme" },
    outputJsonRaw: { title: "Titre de test", bodyHtml: "<p>Corps de test.</p>" },
    doctrineCheckPassed: true,
    qualityScore: 80,
    campaignId: null,
  };
  h.reviewArticle.mockResolvedValue(juge("publish"));
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
});

describe("garde humaine : verdict « publish »", () => {
  it.each(["pending", "rejected", "needs_edits"])(
    "fiche %s : needs_review, aucune publication, fiche jamais approuvée",
    async (statut) => {
      h.etat.fiche = { id: "rq-1", status: statut, reviewedBy: "relecteur-1" };
      await lancer();
      expect(h.etat.ligne!["status"]).toBe("needs_review");
      expect(h.enqueuePublish).not.toHaveBeenCalled();
      expect(h.etat.fiche!["status"]).not.toBe("approved");
    },
  );

  it("marque « annulé par un humain, relancé » sans fiche : needs_review, fiche pending, zéro publication", async () => {
    h.etat.ligne!["inputPayload"] = { primaryKeyword: "ia pme", relectureHumaineExigee: true };
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
    expect(h.enqueuePublish).not.toHaveBeenCalled();
    expect(h.etat.fiche!["status"]).toBe("pending");
  });

  it("fiche créée en pending entre la lecture et l'écriture : needs_review, zéro publication", async () => {
    h.etat.apresLecture = () => {
      h.etat.apresLecture = null;
      h.etat.fiche = { id: "rq-1", status: "pending" };
    };
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
    expect(h.etat.ligne!["qualityImprovementAttempts"]).toBe(1); // une seule passe comptée
    expect(h.enqueuePublish).not.toHaveBeenCalled();
    expect(h.etat.fiche!["status"]).toBe("pending");
  });

  it("témoin : sans fiche ni marque, la publication part comme avant", async () => {
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("approved");
    expect(h.enqueuePublish).toHaveBeenCalledTimes(1);
    expect(h.etat.fiche!["status"]).toBe("approved");
  });

  it("fiche déjà approuvée par un humain : publiée, relecteur conservé", async () => {
    h.etat.fiche = { id: "rq-1", status: "approved", reviewedBy: "relecteur-1" };
    await lancer();
    expect(h.enqueuePublish).toHaveBeenCalledTimes(1);
    expect(h.etat.fiche!["reviewedBy"]).toBe("relecteur-1");
  });

  it("fiche promue (promoted_t1) apparue à l'écriture : job needs_review, fiche rendue à la relecture, rien n'est enfilé", async () => {
    h.etat.apresLecture = () => {
      h.etat.apresLecture = null;
      h.etat.fiche = { id: "rq-1", status: "promoted_t1" };
    };
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
    expect(h.etat.fiche!["status"]).toBe("pending");
    expect(h.enqueuePublish).not.toHaveBeenCalled();
  });

  it("sortie needs_review de la boucle : une approbation ANTÉRIEURE à la passe repasse en attente", async () => {
    h.etat.ligne!["qualityImprovementAttempts"] = 9; // plafond atteint : sortie needs_review
    h.etat.fiche = {
      id: "rq-1",
      status: "approved",
      reviewedBy: "relecteur-1",
      reviewedAt: new Date("2020-01-01T00:00:00Z"),
    };
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
    expect(h.etat.fiche!["status"]).toBe("pending");
    expect(h.etat.fiche!["reviewedBy"]).toBeNull();
    expect(h.enqueuePublish).not.toHaveBeenCalled();
  });

  it("sortie needs_review : une approbation donnée PENDANT la passe n'est pas défaite", async () => {
    h.etat.ligne!["qualityImprovementAttempts"] = 9;
    h.etat.fiche = {
      id: "rq-1",
      status: "approved",
      reviewedBy: "relecteur-1",
      reviewedAt: new Date(Date.now() + 60_000),
    };
    await lancer();
    expect(h.etat.fiche!["status"]).toBe("approved");
  });
});

describe("titre du plan 365 : la relecture obligatoire de la console l'emporte sur le juge", () => {
  it("relecture obligatoire (réglage absent) : needs_review, aucune publication", async () => {
    h.etat.plan365 = true;
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
    expect(h.enqueuePublish).not.toHaveBeenCalled();
  });

  it("relecture levée : approuvé comme avant", async () => {
    h.etat.plan365 = true;
    h.etat.politiques = { publicationSansRelectureAutorisee: true };
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("approved");
    expect(h.enqueuePublish).toHaveBeenCalledTimes(1);
  });
});

describe("C33 — alerte de budget de la boucle qualité", () => {
  it("plafond mensuel atteint : alerte appelée ET décision inchangée (needs_review)", async () => {
    h.etat.depenseMois = 2000;
    await lancer();
    expect(h.signalerBudget).toHaveBeenCalledWith(
      expect.objectContaining({
        budget: "boucle_qualite_mois",
        niveau: "bloque",
        plafondUsd: 1000,
      }),
    );
    expect(h.etat.ligne!["status"]).toBe("needs_review");
  });

  it("alerte qui rejette : même décision", async () => {
    h.signalerBudget.mockRejectedValueOnce(new Error("HS"));
    h.etat.depenseMois = 2000;
    await lancer();
    expect(h.etat.ligne!["status"]).toBe("needs_review");
  });

  it("sous le plafond : la bannière « bloqué » est levée, aucun blocage signalé", async () => {
    await lancer();
    expect(h.leverBudget).toHaveBeenCalledWith("boucle_qualite_mois");
    expect(h.signalerBudget).not.toHaveBeenCalled();
  });
});
