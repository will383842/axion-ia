import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
/** Écritures de transactions menées à terme : une transaction qui lève est annulée (rien n'y est gardé). */
const committed: string[] = [];
const reviewFindUnique = vi.fn();
const reviewUpdateMany = vi.fn();
const jobFindUnique = vi.fn();
const jobUpdate = vi.fn();
const activityLog = vi.fn();
const queueAdd = vi.fn();
const doctrine = vi.fn();
const porteABlanc = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  let tampon: string[] = [];
  const tx = {
    reviewQueue: {
      updateMany: (a: unknown) => {
        tampon.push("reviewQueue.updateMany");
        return reviewUpdateMany(a);
      },
    },
    contentGenJob: {
      update: (a: unknown) => {
        tampon.push("contentGenJob.update");
        return jobUpdate(a);
      },
      findUnique: (a: unknown) => jobFindUnique(a),
    },
  };
  return {
    prisma: {
      reviewQueue: {
        findUnique: (a: unknown) => reviewFindUnique(a),
        updateMany: (a: unknown) => reviewUpdateMany(a),
      },
      contentGenJob: { update: (a: unknown) => jobUpdate(a) },
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
        tampon = [];
        const r = await fn(tx);
        committed.push(...tampon);
        return r;
      },
    },
  };
});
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

vi.mock("@/server/content-gen/quality/barrieres-publication", () => ({
  controlerSurfacePublication: (...a: unknown[]) => doctrine(...a),
  resumerViolations: (v: Array<{ code: string; champ: string }>) =>
    v.map((x) => `${x.code}@${x.champ}`).join(", "),
}));

vi.mock("@/server/content-gen/porte-qualite-a-blanc-io", () => ({
  porteABlancPourFiche: (...a: unknown[]) => porteABlanc(...a),
}));

import { approveReviewFormeSeule as publier } from "../review";
import {
  empreinteForme,
  type AnalyseForme,
} from "@/server/content-gen/porte-qualite/derogation-forme";

const MOTIF = "Relu à la main : la description est un peu longue mais fidèle, publication assumée.";
const SORTIE = {
  title: "Titre",
  bodyHtml: "<p>Texte neutre.</p>",
  metaDescription: "Une description.",
  factCheckClaudePasse: true,
};
const FORME: AnalyseForme = {
  seule: true,
  criteres: ["B11"],
  raisons: ["Titre de page trop long."],
};
const MESSAGE = "Retenue par la porte qualité : B11. Rien n'est approuvé.";
const retenue = (forme: AnalyseForme | null, sortie: unknown = SORTIE) => ({
  retenue: true as const,
  ids: ["B11"],
  message: MESSAGE,
  forme,
  empreinteJugee: empreinteForme(sortie),
});
const fiche = (output: unknown) => ({
  id: "rev-1",
  status: "pending",
  jobId: "job-1",
  job: { id: "job-1", contentType: "blog_article", outputJsonRaw: output },
});
const session = (role: string) => ({ user: { id: "u-1", email: "will@axion-ia.com", role } });

beforeEach(() => {
  vi.clearAllMocks();
  committed.length = 0;
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue(session("editor"));
  reviewFindUnique.mockResolvedValue(fiche(SORTIE));
  jobFindUnique.mockResolvedValue({ contentType: "blog_article", outputJsonRaw: SORTIE });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  jobUpdate.mockResolvedValue({});
  queueAdd.mockResolvedValue({});
  doctrine.mockReturnValue([]);
  porteABlanc.mockResolvedValue(retenue(FORME));
});

describe("approveReviewFormeSeule (« Publier quand même »)", () => {
  it("forme seule + motif : marqueur posé, fiche approuvée, publication enfilée, journal", async () => {
    expect(await publier("rev-1", MOTIF)).toEqual({ ok: true });
    const maj = jobUpdate.mock.calls[0]![0] as { data: { outputJsonRaw: Record<string, unknown> } };
    expect(maj.data.outputJsonRaw.derogationForme).toMatchObject({
      par: "u-1",
      motif: MOTIF,
      criteres: ["B11"],
      empreinte: empreinteForme(SORTIE),
    });
    expect(maj.data.outputJsonRaw.factCheckClaudePasse).toBe(true);
    expect(queueAdd).toHaveBeenCalledWith(
      "publish",
      { reviewQueueId: "rev-1", promoteToTier1: true },
      expect.anything(),
    );
    const j = activityLog.mock.calls[0]![0] as { action: string; changes: Record<string, unknown> };
    expect(j.action).toBe("content-gen.review.approve-forme-seule");
    expect(j.changes).toMatchObject({ motif: MOTIF, criteres: ["B11"], userId: "u-1" });
  });

  it("forme + fond : refus qui nomme ce qui bloque, rien d'écrit ni d'enfilé", async () => {
    porteABlanc.mockResolvedValue(
      retenue({
        seule: false,
        bloquants: [{ id: "B11", raison: "Sources externes insuffisantes : 0 sur 2." }],
      }),
    );
    const r = await publier("rev-1", MOTIF);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/Sources externes/) });
    expect(r.ok === false && r.message).toMatch(/forme seule/);
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(jobUpdate).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("motif trop court ou trop long : refus, rien d'écrit", async () => {
    for (const m of ["", "ok pour moi", "x".repeat(1001)]) {
      expect(await publier("rev-1", m)).toMatchObject({
        ok: false,
        message: expect.stringMatching(/motif/i),
      });
    }
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("rôle lecture : refus, rien d'écrit", async () => {
    authMock.mockResolvedValue(session("reader"));
    await expect(publier("rev-1", MOTIF)).rejects.toThrow();
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("note sous le seuil : refus", async () => {
    reviewFindUnique.mockResolvedValue({
      ...fiche(SORTIE),
      job: { ...fiche(SORTIE).job, qualityScore: 60 },
    });
    expect(await publier("rev-1", MOTIF)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/sous le seuil/i),
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("fiche non retenue par la porte : renvoie vers « Approuver »", async () => {
    porteABlanc.mockResolvedValue({ retenue: false });
    expect(await publier("rev-1", MOTIF)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Approuver/),
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("texte modifié entre le jugement et l'écriture : refus, transaction annulée", async () => {
    jobFindUnique.mockResolvedValue({
      contentType: "blog_article",
      outputJsonRaw: { ...SORTIE, bodyHtml: "<p>Texte changé.</p>" },
    });
    expect(await publier("rev-1", MOTIF)).toMatchObject({ ok: false });
    expect(committed).toEqual([]);
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("vérification des faits non réussie : refus", async () => {
    const sans = { ...SORTIE, factCheckClaudePasse: undefined };
    reviewFindUnique.mockResolvedValue(fiche(sans));
    jobFindUnique.mockResolvedValue({ contentType: "blog_article", outputJsonRaw: sans });
    porteABlanc.mockResolvedValue(retenue(FORME, sans));
    expect(await publier("rev-1", MOTIF)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/faits/i),
    });
    expect(committed).toEqual([]);
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("interdit de publication dans le texte : refus", async () => {
    doctrine.mockReturnValue([{ code: "X", champ: "bodyHtml" }]);
    expect(await publier("rev-1", MOTIF)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Interdit de publication/),
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });
});
