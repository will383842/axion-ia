import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
/** Écritures de transactions menées à terme : une transaction qui lève est annulée (rien n'y est gardé). */
const committed: string[] = [];
const reviewFindUnique = vi.fn();
const reviewUpdateMany = vi.fn();
const jobFindUnique = vi.fn();
const jobUpdate = vi.fn();
const verdictFindFirst = vi.fn();
const activityLog = vi.fn();
const queueAdd = vi.fn();
const configLue = vi.fn();
const plafondJour = vi.fn();
const publiesJour = vi.fn();

import { avecCorps } from "./corps-neutre";

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  let tampon: string[] = [];
  const tx = {
    factCheckClaim: { findMany: async () => [] },
    reviewQueue: {
      findUnique: async (a: unknown) => avecCorps(await reviewFindUnique(a)),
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
        findUnique: async (a: unknown) => avecCorps(await reviewFindUnique(a)),
        updateMany: (a: unknown) => reviewUpdateMany(a),
      },
      contentGenJob: {
        update: (a: unknown) => jobUpdate(a),
        findUnique: (a: unknown) => jobFindUnique(a),
      },
      contentQualityVerdict: { findFirst: (a: unknown) => verdictFindFirst(a) },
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
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: (...a: unknown[]) => configLue(...a),
}));
vi.mock("@/server/content-gen/porte-qualite-point-final-io", () => ({
  lirePlafondSecuriteJour: () => plafondJour(),
  compterPubliesAujourdhuiBrut: () => publiesJour(),
}));
vi.mock("@/server/content-gen/quality/barrieres-publication", () => ({
  controlerSurfacePublication: () => [],
  resumerViolations: () => "",
}));

import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { approveReview, approveReviewMalgreScore, promoteToTier1 } from "../review";

const MOTIF = "Relu à la main : la note est basse sur la lisibilité seulement, le fond est juste.";
const CRITERES = ["B01", "B03", "B14", "B15", "B02"].map((id) => ({ id, statut: "ok" }));
const session = (role: string) => ({ user: { id: "u-1", email: "admin@example.test", role } });
const fiche = (score: number | null = 60) => ({
  id: "rev-1",
  status: "pending",
  jobId: "job-1",
  job: { id: "job-1", qualityScore: score },
});
const SORTIE = { title: "Titre", bodyHtml: "<p>Texte.</p>" };

beforeEach(() => {
  vi.clearAllMocks();
  committed.length = 0;
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue(session("super_admin"));
  reviewFindUnique.mockResolvedValue(fiche());
  configLue.mockResolvedValue({ minScoreThreshold: 75 });
  // Le verdict stocké est une enveloppe qui porte l'empreinte du texte jugé.
  verdictFindFirst.mockResolvedValue({
    criteres: { titre: "Titre", empreinte: empreinteSortie(SORTIE), criteres: CRITERES },
    createdAt: new Date("2026-12-17T09:30:00Z"),
  });
  jobFindUnique.mockResolvedValue({
    contentType: "blog_article",
    outputJsonRaw: SORTIE,
    qualityScore: 60,
    doctrineCheckPassed: true,
  });
  plafondJour.mockResolvedValue(5);
  publiesJour.mockResolvedValue(1);
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  jobUpdate.mockResolvedValue({});
  queueAdd.mockResolvedValue({});
});

describe("approveReview / promoteToTier1 : refus sous le seuil minimum de la boucle", () => {
  it("approveReview REFUSE une note sous le seuil, sans écriture ni envoi, avec renvoi vers « Publier malgré le score »", async () => {
    const r = await approveReview("rev-1");
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.message).toContain("Publier malgré le score");
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("promoteToTier1 REFUSE aussi une note sous le seuil", async () => {
    const r = await promoteToTier1("rev-1");
    expect(r).toMatchObject({ ok: false });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("utilise le défaut partagé (75) quand le réglage est vide, et laisse passer 75 pile", async () => {
    configLue.mockResolvedValue({});
    reviewFindUnique.mockResolvedValue(fiche(74));
    expect(await approveReview("rev-1")).toMatchObject({ ok: false });
    reviewFindUnique.mockResolvedValue(fiche(75));
    expect(await approveReview("rev-1")).toEqual({ ok: true });
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });
});

describe("approveReviewMalgreScore (action avec Prisma et file simulés)", () => {
  it("cas nominal : fiche approuvée, marque posée, publication enfilée, journal écrit", async () => {
    expect(await approveReviewMalgreScore("rev-1", MOTIF, true)).toEqual({ ok: true });
    const fic = reviewUpdateMany.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(fic.data).toMatchObject({ status: "approved", reviewedBy: "u-1" });
    const maj = jobUpdate.mock.calls[0]![0] as { data: { outputJsonRaw: Record<string, unknown> } };
    expect(maj.data.outputJsonRaw.forcageSousSeuil).toMatchObject({ par: "u-1", score: 60 });
    expect(queueAdd).toHaveBeenCalledWith(
      "publish",
      { reviewQueueId: "rev-1", promoteToTier1: true },
      expect.anything(),
    );
    expect(activityLog.mock.calls[0]![0]).toMatchObject({
      action: "content-gen.review.approve-malgre-score",
    });
  });

  it("rôle admin : refus renvoyé, rien d'écrit", async () => {
    authMock.mockResolvedValue(session("admin"));
    expect(await approveReviewMalgreScore("rev-1", MOTIF, true)).toMatchObject({ ok: false });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("entrée refusée (note au seuil) : message renvoyé, aucune écriture, aucun envoi", async () => {
    jobFindUnique.mockResolvedValue({
      contentType: "blog_article",
      outputJsonRaw: SORTIE,
      qualityScore: 80,
      doctrineCheckPassed: true,
    });
    const r = await approveReviewMalgreScore("rev-1", MOTIF, true);
    expect(r).toMatchObject({ ok: false });
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
    expect(jobUpdate).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("verdict puis mise à jour du job par le worker d'amélioration (texte inchangé) : forçage ACCEPTÉ", async () => {
    // Le worker d'amélioration réécrit le job (updatedAt bouge) sans toucher au texte :
    // la fraîcheur se juge à l'empreinte du texte, jamais à la date.
    jobFindUnique.mockResolvedValue({
      contentType: "blog_article",
      outputJsonRaw: { ...SORTIE },
      qualityScore: 60,
      doctrineCheckPassed: true,
      updatedAt: new Date("2026-12-17T23:00:00Z"),
    });
    expect(await approveReviewMalgreScore("rev-1", MOTIF, true)).toEqual({ ok: true });
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });

  it("texte modifié depuis le verdict : refus (verdict d'un autre texte)", async () => {
    jobFindUnique.mockResolvedValue({
      contentType: "blog_article",
      outputJsonRaw: { title: "Titre", bodyHtml: "<p>Texte réécrit.</p>" },
      qualityScore: 60,
      doctrineCheckPassed: true,
    });
    const r = await approveReviewMalgreScore("rev-1", MOTIF, true);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.message).toContain("ne correspond pas au texte actuel");
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
  });

  it("aucun verdict (porte en observation éteinte) : refus lisible, sans crash", async () => {
    verdictFindFirst.mockResolvedValue(null);
    const r = await approveReviewMalgreScore("rev-1", MOTIF, true);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.message).toContain("Aucun verdict de la porte qualité");
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
  });

  it("réglage de la boucle illisible : refus lisible, rien d'approuvé", async () => {
    configLue.mockRejectedValue(new Error("db"));
    const r = await approveReviewMalgreScore("rev-1", MOTIF, true);
    expect(r).toMatchObject({ ok: false });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("approbation ordinaire : le seuil est rejoué dans l'updateMany atomique", async () => {
    reviewFindUnique.mockResolvedValue(fiche(80));
    expect(await approveReview("rev-1")).toEqual({ ok: true });
    const a = reviewUpdateMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(a.where).toMatchObject({
      job: { OR: [{ qualityScore: null }, { qualityScore: { gte: 75 } }] },
    });
  });

  it("plafond du jour illisible : refus renvoyé", async () => {
    plafondJour.mockRejectedValue(new Error("redis"));
    expect(await approveReviewMalgreScore("rev-1", MOTIF, true)).toMatchObject({ ok: false });
    expect(committed).toEqual([]); // transaction annulée : rien de gardé
  });

  it("envoi en échec : la fiche revient en attente et le marqueur est retiré", async () => {
    queueAdd.mockRejectedValue(new Error("redis down"));
    const initial = {
      contentType: "blog_article",
      outputJsonRaw: SORTIE,
      qualityScore: 60,
      doctrineCheckPassed: true,
    };
    // Après l'écriture de la transaction, le job relu porte la sortie marquée (comme en base).
    jobFindUnique.mockImplementation(async () =>
      jobUpdate.mock.calls.length === 0
        ? initial
        : {
            ...initial,
            outputJsonRaw: (jobUpdate.mock.calls[0]![0] as { data: { outputJsonRaw: unknown } })
              .data.outputJsonRaw,
          },
    );
    await expect(approveReviewMalgreScore("rev-1", MOTIF, true)).rejects.toThrow(
      "publication_non_enfilee",
    );
    // 1) approbation, 2) compensation de la fiche (remise en attente).
    const compensation = reviewUpdateMany.mock.calls.at(-1)![0] as {
      data: Record<string, unknown>;
    };
    expect(compensation.data).toMatchObject({ status: "pending" });
    // Le dernier écrit sur le job (compensation) est une sortie SANS la marque de forçage.
    const dernier = jobUpdate.mock.calls.at(-1)![0] as {
      data: { outputJsonRaw: Record<string, unknown> };
    };
    expect(jobUpdate).toHaveBeenCalledTimes(2);
    expect(dernier.data.outputJsonRaw).not.toHaveProperty("forcageSousSeuil");
    expect(dernier.data.outputJsonRaw.title).toBe("Titre");
  });

  it("second appel : la fiche n'est plus en attente → refus renvoyé", async () => {
    reviewFindUnique.mockResolvedValue({ ...fiche(), status: "approved" });
    expect(await approveReviewMalgreScore("rev-1", MOTIF, true)).toEqual({
      ok: false,
      message: "Cette fiche a déjà été traitée. Rechargez la page.",
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });
});
