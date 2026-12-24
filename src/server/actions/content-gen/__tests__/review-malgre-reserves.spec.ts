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

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  let tampon: string[] = [];
  const tx = {
    factCheckClaim: { findMany: async () => [] },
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
      factCheckClaim: { findMany: async () => [] },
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

import { approveReviewMalgreReserves as approuver } from "../review";
import { analyserReserves } from "@/server/content-gen/fact-check/derogation-reserves";

const MOTIF =
  "Relu à la main : sources vues sur le site officiel, phrases gardées en connaissance.";
const AVEC_RESERVE = {
  title: "Titre",
  bodyHtml: "<p>Texte neutre.</p>",
  barrieresRelecture: [
    {
      code: "fact-check-claude",
      libelle: "x",
      detail: {
        contredites: 0,
        non_verifiees: 2,
        constats: [
          { statut: "non-verifiee", affirmation: "Phrase A." },
          { statut: "non-verifiee", affirmation: "Phrase B." },
        ],
      },
    },
  ],
};
const fiche = (output: unknown, status = "pending") => ({
  id: "rev-1",
  status,
  jobId: "job-1",
  job: { id: "job-1", contentType: "blog_article", outputJsonRaw: output },
});
function vue(o: unknown = AVEC_RESERVE): string {
  const a = analyserReserves(o);
  return a.etat === "avec_reserve" ? a.empreinteReserves : "0".repeat(64);
}
const session = (role: string) => ({ user: { id: "u-1", email: "will@axion-ia.com", role } });

beforeEach(() => {
  vi.clearAllMocks();
  committed.length = 0;
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue(session("super_admin"));
  reviewFindUnique.mockResolvedValue(fiche(AVEC_RESERVE));
  jobFindUnique.mockResolvedValue({ contentType: "blog_article", outputJsonRaw: AVEC_RESERVE });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  jobUpdate.mockResolvedValue({});
  queueAdd.mockResolvedValue({});
  doctrine.mockReturnValue([]);
});

describe("approveReviewMalgreReserves", () => {
  it("note 60 sous le seuil (75) : refus, aucune écriture, rien d'enfilé", async () => {
    reviewFindUnique.mockResolvedValue({
      ...fiche(AVEC_RESERVE),
      job: { ...fiche(AVEC_RESERVE).job, qualityScore: 60 },
    });
    expect(await approuver("rev-1", MOTIF, vue())).toMatchObject({
      ok: false,
      message: expect.stringMatching(/sous le seuil/i),
    });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(jobUpdate).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("le filtre atomique de la fiche porte le seuil de note", async () => {
    await approuver("rev-1", MOTIF, vue());
    const fic = reviewUpdateMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(fic.where).toMatchObject({
      job: { OR: [{ qualityScore: null }, { qualityScore: { gte: 75 } }] },
    });
  });

  it("cas nominal : marqueur, fiche approuvée, publication enfilée, journal complet", async () => {
    await approuver("rev-1", MOTIF, vue());
    const maj = jobUpdate.mock.calls[0]![0] as { data: { outputJsonRaw: Record<string, unknown> } };
    expect(maj.data.outputJsonRaw.derogationReserves).toMatchObject({ par: "u-1", motif: MOTIF });
    expect(maj.data.outputJsonRaw.factCheckClaudePasse).toBeUndefined();
    const fic = reviewUpdateMany.mock.calls[0]![0] as {
      where: unknown;
      data: Record<string, unknown>;
    };
    expect(fic.where).toMatchObject({ id: "rev-1", status: "pending" });
    expect(fic.data).toMatchObject({ status: "approved", reviewedBy: "u-1" });
    // Les notes sont écrites APRÈS le verrou et la relecture du texte frais.
    const notes = reviewUpdateMany.mock.calls[1]![0] as { data: Record<string, unknown> };
    expect(String(notes.data.reviewNotes)).toMatch(/malgré les réserves/i);
    expect(queueAdd).toHaveBeenCalledWith(
      "publish",
      { reviewQueueId: "rev-1", promoteToTier1: true },
      expect.anything(),
    );
    const j = activityLog.mock.calls[0]![0] as { action: string; changes: Record<string, unknown> };
    expect(j.action).toBe("content-gen.review.approve-malgre-reserves");
    expect(j.changes).toMatchObject({
      motif: MOTIF,
      phrasesNonVerifiees: ["Phrase A.", "Phrase B."],
      userId: "u-1",
    });
    expect(typeof j.changes.le).toBe("string");
  });

  it("rôle insuffisant (admin, editor) : refus, rien d'écrit", async () => {
    for (const role of ["admin", "editor"]) {
      authMock.mockResolvedValue(session(role));
      await expect(approuver("rev-1", MOTIF, vue())).rejects.toThrow();
    }
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("non connecté : refus", async () => {
    authMock.mockResolvedValue(null);
    await expect(approuver("rev-1", MOTIF, vue())).rejects.toThrow();
  });

  it("motif absent ou trop court : refus", async () => {
    expect(await approuver("rev-1", "", vue())).toMatchObject({
      ok: false,
      message: expect.stringMatching(/motif/i),
    });
    expect(await approuver("rev-1", "ok pour moi", vue())).toMatchObject({
      ok: false,
      message: expect.stringMatching(/motif/i),
    });
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
  });

  it("affirmation contredite : refus", async () => {
    const o = JSON.parse(JSON.stringify(AVEC_RESERVE));
    o.barrieresRelecture[0].detail.contredites = 1;
    jobFindUnique.mockResolvedValue({ contentType: "blog_article", outputJsonRaw: o });
    expect(await approuver("rev-1", MOTIF, vue())).toMatchObject({
      ok: false,
      message: expect.stringMatching(/contredite/i),
    });
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
  });

  it("vérification absente, en erreur ou déjà réussie : refus", async () => {
    for (const o of [
      { title: "x" },
      { ...AVEC_RESERVE, factCheckClaudePasse: true },
      {
        barrieresRelecture: [{ code: "fact-check-claude", detail: { erreur: true } }],
      },
    ]) {
      jobFindUnique.mockResolvedValue({ contentType: "blog_article", outputJsonRaw: o });
      expect(await approuver("rev-1", MOTIF, vue())).toMatchObject({ ok: false });
    }
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
  });

  it("garde échouée (interdit de publication dans le texte) : refus avant écriture", async () => {
    doctrine.mockReturnValue([{ code: "PRIX", champ: "corps", extrait: "1 490 €" }]);
    expect(await approuver("rev-1", MOTIF, vue())).toMatchObject({
      ok: false,
      message: expect.stringMatching(/interdit/i),
    });
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("réserves changées entre l'affichage et l'envoi : refus, rien d'écrit", async () => {
    const autre = JSON.parse(JSON.stringify(AVEC_RESERVE));
    autre.barrieresRelecture[0].detail.non_verifiees = 6;
    jobFindUnique.mockResolvedValue({ contentType: "blog_article", outputJsonRaw: autre });
    expect(await approuver("rev-1", MOTIF, vue())).toMatchObject({
      ok: false,
      message: expect.stringMatching(/changé/i),
    });
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
    expect(jobUpdate).not.toHaveBeenCalled();
  });

  it("empreinte absente ou mal formée : refus", async () => {
    expect(await approuver("rev-1", MOTIF, "")).toMatchObject({ ok: false });
  });

  it("journal : l'identifiant de fiche (cuid) n'est jamais passé en target_id (UUID)", async () => {
    await approuver("rev-1", MOTIF, vue());
    const j = activityLog.mock.calls[0]![0] as { targetId: unknown; changes: { reviewId: string } };
    expect(j.targetId).toBeNull();
    expect(j.changes.reviewId).toBe("rev-1");
  });

  it("fiche déjà traitée (course) : refus, aucun marqueur conservé, rien d'enfilé", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    expect(await approuver("rev-1", MOTIF, vue())).toEqual({
      ok: false,
      message: "Cette fiche a déjà été traitée. Rechargez la page.",
    });
    expect(jobUpdate).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("sans file de publication : refus avant toute écriture", async () => {
    delete process.env.REDIS_URL;
    // Refus RENVOYÉ (un texte levé est masqué en production), jamais levé.
    expect(await approuver("rev-1", MOTIF, vue())).toEqual({
      ok: false,
      message: expect.stringContaining("REDIS_URL absent"),
    });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("envoi raté : fiche remise en attente ET marque de dérogation retirée, journalisé", async () => {
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    // La lecture fraîche suivante rend la sortie avec la marque que l'action vient d'écrire.
    jobFindUnique.mockImplementation(async () => {
      const ecrit = jobUpdate.mock.calls[0]?.[0] as
        { data: { outputJsonRaw: unknown } } | undefined;
      return {
        contentType: "blog_article",
        outputJsonRaw: ecrit?.data.outputJsonRaw ?? AVEC_RESERVE,
      };
    });
    await expect(approuver("rev-1", MOTIF, vue())).rejects.toThrow("publication_non_enfilee");
    const compensation = reviewUpdateMany.mock.calls.at(-1)![0] as {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    };
    expect(compensation.data).toMatchObject({ status: "pending", reviewedBy: null });
    expect(jobUpdate).toHaveBeenCalledTimes(2);
    const retrait = jobUpdate.mock.calls[1]![0] as {
      data: { outputJsonRaw: Record<string, unknown> };
    };
    expect(retrait.data.outputJsonRaw.derogationReserves).toBeUndefined();
    expect(retrait.data.outputJsonRaw.title).toBe("Titre");
    const actions = activityLog.mock.calls.map((c) => (c[0] as { action: string }).action);
    expect(actions).toContain("content-gen.review.approve-malgre-reserves.annule");
    expect(actions).not.toContain("content-gen.review.approve-malgre-reserves");
  });

  it("envoi raté mais fiche déjà reprise par un autre (compensation sans effet) : marque laissée", async () => {
    queueAdd.mockRejectedValueOnce(new Error("redis down"));
    reviewUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(approuver("rev-1", MOTIF, vue())).rejects.toThrow("publication_non_enfilee");
    expect(jobUpdate).toHaveBeenCalledTimes(1);
  });
});
