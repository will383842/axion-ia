/**
 * Lot F2 — « Demander des modifications » fait vraiment quelque chose : chaque refus est RENVOYÉ
 * avant tout changement d'état (fiche inchangée, rien enfilé) ; la promotion se compense en UNE
 * transaction.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewUpdateMany = vi.fn();
const reviewFindUnique = vi.fn();
const jobUpdate = vi.fn();
const jobUpdateMany = vi.fn();
const queueAdd = vi.fn();
const activityLog = vi.fn();
const transaction = vi.fn();
const configFindUnique = vi.fn();

import { avecCorps } from "./corps-neutre";

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    factCheckClaim: { findMany: async () => [] },
    reviewQueue: {
      updateMany: (a: unknown) => reviewUpdateMany(a),
      findUnique: async (a: unknown) => avecCorps(await reviewFindUnique(a)),
      findMany: vi.fn(async () => []),
    },
    contentGenJob: {
      update: (a: unknown) => jobUpdate(a),
      updateMany: (a: unknown) => jobUpdateMany(a),
    },
    contentGenConfig: { findUnique: (a: unknown) => configFindUnique(a) },
    $transaction: (ops: unknown) => transaction(ops, prisma),
  };
  return { prisma };
});
const sentryCapture = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureException: sentryCapture }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: (...a: unknown[]) => queueAdd(...a),
    getJob: async () => null,
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => activityLog(a),
}));

import { promoteToTier1, requestEdits } from "../review";

const COMMENT = "Merci d'ajouter trois exemples chiffrés.";

function fiche(jobOver: Record<string, unknown> = {}) {
  return {
    jobId: "job-1",
    status: "pending",
    job: {
      qualityScore: 80,
      qualityImprovementAttempts: 0,
      contentType: "blog_article",
      createdBy: "admin-1",
      idempotencyKey: null,
      inputPayload: {},
      outputJsonRaw: { title: "T" },
      ...jobOver,
    },
  };
}

function reglages(cle: string, valeur: unknown) {
  configFindUnique.mockImplementation(async ({ where }: { where: { key: string } }) =>
    where.key === cle ? { value: valeur } : null,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  reviewFindUnique.mockResolvedValue(fiche());
  configFindUnique.mockResolvedValue(null);
  jobUpdate.mockResolvedValue({});
  jobUpdateMany.mockResolvedValue({ count: 0 });
  queueAdd.mockResolvedValue({});
  transaction.mockImplementation(async (ops: unknown, tx: unknown) => {
    if (typeof ops === "function") return (ops as (t: unknown) => Promise<unknown>)(tx);
    for (const op of ops as unknown[]) await op;
    return undefined;
  });
});

describe("requestEdits — refus AVANT tout changement d'état", () => {
  beforeEach(() => jobUpdateMany.mockResolvedValue({ count: 1 }));

  const CAS: ReadonlyArray<readonly [string, () => void, string]> = [
    [
      "boucle désactivée",
      () => reglages("quality_loop", { enabled: false }),
      "La réécriture automatique est désactivée. Rien n'a été lancé.",
    ],
    [
      "budget mensuel atteint",
      () => {
        const mois = new Date().toISOString().slice(0, 7);
        configFindUnique.mockImplementation(async ({ where }: { where: { key: string } }) =>
          where.key === "quality_loop_month_spent" ? { value: { month: mois, usd: 100 } } : null,
        );
      },
      "Le budget mensuel de réécriture est atteint. Rien n'a été lancé.",
    ],
    [
      "essais épuisés",
      () => reviewFindUnique.mockResolvedValue(fiche({ qualityImprovementAttempts: 3 })),
      "Le nombre de réécritures autorisées est atteint. Corrigez à la main ou rejetez.",
    ],
    [
      "dépôt manuel",
      () => reviewFindUnique.mockResolvedValue(fiche({ createdBy: "depot-manuel" })),
      "Ce texte n'est jamais réécrit automatiquement.",
    ],
    [
      "brouillon d'essai",
      () => reviewFindUnique.mockResolvedValue(fiche({ idempotencyKey: "essai-claude-42" })),
      "Ce texte n'est jamais réécrit automatiquement.",
    ],
    [
      "article de la chaîne éditoriale",
      () =>
        reviewFindUnique.mockResolvedValue(
          fiche({ outputJsonRaw: { title: "T", chaine: { a: 1 } } }),
        ),
      "Cet article vient de la chaîne éditoriale : il ne peut pas être réécrit ici.",
    ],
  ];

  it.each(CAS)(
    "%s : refus renvoyé, fiche inchangée, rien enfilé",
    async (_n, preparer, message) => {
      preparer();
      expect(await requestEdits("rev-1", COMMENT)).toEqual({ ok: false, message });
      expect(transaction).not.toHaveBeenCalled();
      expect(reviewUpdateMany).not.toHaveBeenCalled();
      expect(jobUpdate).not.toHaveBeenCalled();
      expect(queueAdd).not.toHaveBeenCalled();
    },
  );

  it("à max essais faits, la demande humaine est acceptée (max + 1)", async () => {
    reviewFindUnique.mockResolvedValue(fiche({ qualityImprovementAttempts: 2 }));
    expect(await requestEdits("rev-1", COMMENT)).toEqual({ ok: true });
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });

  it("un guide pilier a droit à 3 essais + 1 : 3 essais faits ne refusent pas", async () => {
    reviewFindUnique.mockResolvedValue(
      fiche({ contentType: "guide_pilier", qualityImprovementAttempts: 3 }),
    );
    expect(await requestEdits("rev-1", COMMENT)).toEqual({ ok: true });
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });

  it("consigne trop courte : refus lisible, aucune exception, rien changé", async () => {
    const r = await requestEdits("rev-1", "court");
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ message: expect.stringContaining("trop courte") });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("file Redis absente : refus lisible, aucune exception, fiche inchangée", async () => {
    // La file est un singleton de module : on recharge `review` sans REDIS_URL.
    vi.resetModules();
    delete process.env.REDIS_URL;
    const { requestEdits: sansFile } = await import("../review");
    const r = await sansFile("rev-1", COMMENT);
    expect(r.ok).toBe(false);
    expect(transaction).not.toHaveBeenCalled();
    expect(reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("sans refus : la fiche passe en needs_edits et la demande part", async () => {
    expect(await requestEdits("rev-1", COMMENT)).toEqual({ ok: true });
    expect(reviewUpdateMany).toHaveBeenCalledTimes(1);
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });
});

describe("requestEdits — le job a changé entre la lecture et l'écriture", () => {
  /** Fausse base : le statut du job est évalué par la vraie condition `notIn` ; la transaction annule la fiche si elle lève. */
  function brancher(statutJob: string) {
    const etat = { fiche: "pending" };
    reviewUpdateMany.mockImplementation(async () => {
      if (etat.fiche !== "pending") return { count: 0 };
      etat.fiche = "needs_edits";
      return { count: 1 };
    });
    jobUpdateMany.mockImplementation(async (a: { where: { status: { notIn: string[] } } }) => ({
      count: a.where.status.notIn.includes(statutJob) ? 0 : 1,
    }));
    transaction.mockImplementation(async (ops: unknown, tx: unknown) => {
      const avant = etat.fiche;
      try {
        return await (ops as (t: unknown) => Promise<unknown>)(tx);
      } catch (e) {
        etat.fiche = avant; // retour arrière de la transaction
        throw e;
      }
    });
    return etat;
  }

  it.each([
    "queued",
    "running",
    "generating_text",
    "generating_image",
    "running_qa",
    "quality_improving",
    "publishing",
    "published",
  ])(
    "job passé %s : refus lisible, fiche encore pending, rien en file, rien pour Sentry",
    async (statut) => {
      const etat = brancher(statut);
      const r = await requestEdits("rev-1", COMMENT);
      expect(r).toMatchObject({
        ok: false,
        message: expect.stringContaining("relancée ou publiée"),
      });
      expect(etat.fiche).toBe("pending");
      expect(queueAdd).not.toHaveBeenCalled();
      expect(sentryCapture).not.toHaveBeenCalled();
    },
  );

  it.each([
    "needs_review",
    "approved",
    "failed",
    "cancelled",
    "quarantined_critical",
    "quarantined_factcheck",
  ])("job %s : la demande part", async (statut) => {
    const etat = brancher(statut);
    expect(await requestEdits("rev-1", COMMENT)).toEqual({ ok: true });
    expect(etat.fiche).toBe("needs_edits");
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });
});

describe("promoteToTier1 — compensation (fiche puis job) dans UNE seule transaction", () => {
  it("envoi en échec : la restauration passe par une transaction interactive unique", async () => {
    reviewFindUnique.mockResolvedValue({
      jobId: "job-1",
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      promotedToTier1At: null,
      job: { status: "needs_review", qualityScore: 80 },
    });
    reviewUpdateMany.mockResolvedValue({ count: 1 });
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    // 1re transaction : la promotion ; 2e : la compensation, fiche ET job ensemble.
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(transaction.mock.calls[1]![0]).toBeTypeOf("function");
    const ordre: string[] = [];
    reviewUpdateMany.mock.invocationCallOrder.forEach((o) => ordre.push(`fiche:${o}`));
    const compFiche = reviewUpdateMany.mock.invocationCallOrder.at(-1)!;
    const compJob = jobUpdateMany.mock.invocationCallOrder.at(-1)!;
    expect(compJob).toBeGreaterThan(compFiche);
    expect(jobUpdateMany).toHaveBeenLastCalledWith({
      where: { id: "job-1", status: "publishing" },
      data: { status: "needs_review" },
    });
  });

  it("une écriture de la compensation en échec annule l'ensemble (la transaction rejette)", async () => {
    reviewFindUnique.mockResolvedValue({
      jobId: "job-1",
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      promotedToTier1At: null,
      job: { status: "needs_review", qualityScore: 80 },
    });
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    let n = 0;
    transaction.mockImplementation(async (ops: unknown, tx: unknown) => {
      n++;
      if (n === 2) throw new Error("rollback"); // la compensation entière échoue : rien d'à moitié
      return (ops as (t: unknown) => Promise<unknown>)(tx);
    });
    // L'erreur d'origine reste celle que voit l'appelant ; la compensation échouée est signalée.
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    expect(jobUpdateMany).not.toHaveBeenCalled();
  });
});
