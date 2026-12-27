/**
 * Garde humaine (F110d) : refuser une fiche dont le job est en échec l'annule pour de bon ;
 * approuver pendant une réécriture est refusé lisiblement ; l'approbation normale d'un job
 * `needs_review` passe toujours. Fausses bases à mocks, identifiants de test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewUpdateMany = vi.fn();
const reviewFindUnique = vi.fn();
const reviewFindMany = vi.fn();
const jobUpdateMany = vi.fn();
const queueAdd = vi.fn();

import { avecCorps, avecCorpsListe } from "./corps-neutre";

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
      findMany: async (a: unknown) => avecCorpsListe(await reviewFindMany(a)),
    },
    contentGenJob: {
      update: vi.fn(async () => ({})),
      updateMany: (a: unknown) => jobUpdateMany(a),
    },
    contentGenConfig: { findUnique: async () => null },
    $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: (...a: unknown[]) => queueAdd(...a),
    getJob: async () => null,
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import {
  approveReview,
  approveReviewMalgreReserves,
  approveReviewMalgreScore,
  bulkApproveReviews,
  bulkRejectReviews,
  promoteToTier1,
  rejectReview,
} from "../review";

const MESSAGE_REECRITURE =
  "Ce texte est en cours de réécriture : attendez qu'il soit terminé, puis relisez-le.";

function ficheAvecJob(statutJob: string) {
  reviewFindUnique.mockResolvedValue({
    jobId: "job-1",
    status: "pending",
    job: { status: statutJob, qualityScore: 80 },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  reviewFindMany.mockResolvedValue([]);
  jobUpdateMany.mockResolvedValue({ count: 1 });
  queueAdd.mockResolvedValue({});
  ficheAvecJob("needs_review");
});

describe("refuser une fiche dont le job est en échec", () => {
  it("rejectReview : le job `failed` est annulé (cancelled, date de fin posée), plus repris", async () => {
    expect(await rejectReview("rev-1", "texte refusé par la relecture")).toEqual({ ok: true });
    const a = jobUpdateMany.mock.calls[0]![0] as {
      where: { status: { in: string[] } };
      data: Record<string, unknown>;
    };
    expect(a.where.status.in).toContain("failed");
    expect(a.data["status"]).toBe("cancelled");
    expect(a.data["completedAt"]).toBeInstanceOf(Date);
  });

  it("refus groupé : idem, `failed` fait partie des jobs annulés, avec date de fin", async () => {
    reviewFindMany.mockResolvedValueOnce([{ id: "r1" }]).mockResolvedValueOnce([{ id: "r1" }]);
    await bulkRejectReviews(50, 100);
    const a = jobUpdateMany.mock.calls[0]![0] as {
      where: { status: { in: string[] } };
      data: Record<string, unknown>;
    };
    expect(a.where.status.in).toContain("failed");
    expect(a.data["status"]).toBe("cancelled");
    expect(a.data["completedAt"]).toBeInstanceOf(Date);
  });
});

describe("approuver pendant une réécriture", () => {
  it.each([
    "queued",
    "running",
    "generating_text",
    "generating_image",
    "running_qa",
    "quality_improving",
  ])("job %s : refus lisible renvoyé, fiche inchangée, rien en file", async (statut) => {
    ficheAvecJob(statut);
    expect(await approveReview("rev-1")).toEqual({ ok: false, message: MESSAGE_REECRITURE });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("la requête atomique exclut aussi les jobs en réécriture (course entre lecture et écriture)", async () => {
    await approveReview("rev-1");
    const a = reviewUpdateMany.mock.calls[0]![0] as {
      where: { job: { status: { notIn: string[] } } };
    };
    expect(a.where.job.status.notIn).toEqual(
      expect.arrayContaining(["queued", "running", "generating_text", "quality_improving"]),
    );
  });

  it("job devenu « en réécriture » entre les deux : l'écriture compte 0, refus lisible", async () => {
    reviewUpdateMany.mockResolvedValue({ count: 0 });
    reviewFindUnique
      .mockResolvedValueOnce({ job: { status: "needs_review", qualityScore: 80 } }) // seuil
      .mockResolvedValueOnce({ job: { status: "needs_review", qualityScore: 80 } }) // réécriture (avant)
      .mockResolvedValueOnce({ job: {} }) // fait démenti (aucun)
      .mockResolvedValueOnce({ job: { status: "running", qualityScore: 80 } }) // seuil (après)
      .mockResolvedValueOnce({ job: { status: "running", qualityScore: 80 } }) // réécriture (après)
      .mockResolvedValueOnce({ status: "pending" });
    expect(await approveReview("rev-1")).toEqual({ ok: false, message: MESSAGE_REECRITURE });
  });

  it("approbation normale d'un job needs_review : toujours acceptée et publiée", async () => {
    expect(await approveReview("rev-1")).toEqual({ ok: true });
    expect(reviewUpdateMany).toHaveBeenCalledTimes(1);
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });

  it("approbation groupée : ne sélectionne ni n'écrit les fiches dont le job se réécrit", async () => {
    reviewFindMany.mockResolvedValueOnce([
      {
        id: "r1",
        job: {
          id: "j1",
          contentType: "blog_from_title",
          outputJsonRaw: { title: "Titre", bodyHtml: "<p>Texte neutre.</p>" },
          inputPayload: {},
          campaign: null,
        },
      },
    ]);
    await bulkApproveReviews(75, 5);
    const cherche = reviewFindMany.mock.calls[0]![0] as { where: { job: unknown } };
    expect(JSON.stringify(cherche.where.job)).toContain('"notIn"');
    expect(JSON.stringify(cherche.where.job)).toContain("quality_improving");
    expect(reviewUpdateMany).toHaveBeenCalled();
    const ecrit = reviewUpdateMany.mock.calls[0]![0] as { where: { job: unknown } };
    expect(JSON.stringify(ecrit.where.job)).toContain('"notIn"');
  });
});

describe("promotion et approbations dérogatoires pendant une réécriture", () => {
  beforeEach(() => {
    authMock.mockResolvedValue({
      user: { id: "a-1", email: "a@axion-ia.com", role: "super_admin" },
    });
  });

  it("promoteToTier1 : job en réécriture à la lecture, refus lisible, rien en file", async () => {
    ficheAvecJob("running");
    expect(await promoteToTier1("rev-1")).toEqual({ ok: false, message: MESSAGE_REECRITURE });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("promoteToTier1 : réécriture démarrée entre la lecture et l'écriture, message « en cours de réécriture »", async () => {
    let demarree = false;
    reviewUpdateMany.mockImplementation(async () => {
      demarree = true;
      return { count: 0 };
    });
    reviewFindUnique.mockImplementation(async () => ({
      jobId: "job-1",
      status: "pending",
      job: { status: demarree ? "running" : "needs_review", qualityScore: 80 },
    }));
    expect(await promoteToTier1("rev-1")).toEqual({ ok: false, message: MESSAGE_REECRITURE });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("approveReviewMalgreReserves : job en réécriture, refus lisible", async () => {
    reviewFindUnique.mockResolvedValue({
      id: "rev-1",
      status: "pending",
      job: {
        id: "job-1",
        status: "running",
        qualityScore: 80,
        contentType: "blog_article",
        outputJsonRaw: {},
      },
    });
    expect(
      await approveReviewMalgreReserves("rev-1", "motif suffisamment long", "a".repeat(64)),
    ).toEqual({
      ok: false,
      message: MESSAGE_REECRITURE,
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("approveReviewMalgreScore : job en réécriture, refus lisible", async () => {
    reviewFindUnique.mockResolvedValue({
      id: "rev-1",
      status: "pending",
      job: {
        id: "job-1",
        status: "running",
        qualityScore: 80,
        contentType: "blog_article",
        outputJsonRaw: {},
      },
    });
    expect(await approveReviewMalgreScore("rev-1", "motif suffisamment long", true)).toEqual({
      ok: false,
      message: MESSAGE_REECRITURE,
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });
});
