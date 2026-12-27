/**
 * « Approuver » ne ment plus : la porte qualité est jouée À BLANC avant toute écriture.
 * Retenue : message lisible, aucune écriture, aucune publication enfilée, aucun journal.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewFindUnique = vi.fn();
const reviewFindMany = vi.fn();
const reviewUpdateMany = vi.fn();
const jobUpdate = vi.fn();
const transaction = vi.fn();
const activityLog = vi.fn();
const queueAdd = vi.fn();
const porteABlanc = vi.fn();

import { avecCorps, avecCorpsListe } from "./corps-neutre";

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    factCheckClaim: { findMany: async () => [] },
    reviewQueue: {
      findUnique: async (a: unknown) => avecCorps(await reviewFindUnique(a)),
      findMany: async (a: unknown) => avecCorpsListe(await reviewFindMany(a)),
      updateMany: (a: unknown) => reviewUpdateMany(a),
    },
    contentGenJob: { update: (a: unknown) => jobUpdate(a), findUnique: vi.fn() },
    $transaction: (fn: (tx: unknown) => unknown) => {
      transaction();
      return fn(prisma);
    },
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
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => activityLog(a),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: vi.fn(async (_k: string, def: unknown) => def),
}));
vi.mock("@/server/content-gen/porte-qualite-point-final-io", () => ({
  lirePlafondSecuriteJour: async () => 5,
  compterPubliesAujourdhuiBrut: async () => 0,
}));
vi.mock("@/server/content-gen/quality/barrieres-publication", () => ({
  controlerSurfacePublication: () => [],
  resumerViolations: () => "",
}));
vi.mock("@/server/content-gen/porte-qualite-a-blanc-io", () => ({
  porteABlancPourFiche: (id: string) => porteABlanc(id),
}));

import {
  approveReview,
  approveReviewMalgreReserves,
  approveReviewMalgreScore,
  bulkApproveReviews,
  promoteToTier1,
} from "../review";

const RETENUE = {
  retenue: true as const,
  ids: ["B07", "B11", "B11c"],
  message:
    "Retenue par la porte qualité : B07, B11, B11c. B07 (apport original) : x. Rien n'est approuvé.",
};
const MOTIF =
  "Relu à la main : sources vues sur le site officiel, phrases gardées en connaissance.";
const fiche = {
  id: "rev-1",
  status: "pending",
  jobId: "job-1",
  job: { id: "job-1", status: "needs_review", contentType: "blog_from_rss", qualityScore: 90 },
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({
    user: { id: "u-1", email: "will@axion-ia.com", role: "super_admin" },
  });
  reviewFindUnique.mockResolvedValue(fiche);
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  jobUpdate.mockResolvedValue({});
  queueAdd.mockResolvedValue({});
  porteABlanc.mockResolvedValue({ retenue: false });
});

function aucuneEcriture() {
  expect(reviewUpdateMany).not.toHaveBeenCalled();
  expect(transaction).not.toHaveBeenCalled();
  expect(jobUpdate).not.toHaveBeenCalled();
  expect(queueAdd).not.toHaveBeenCalled();
  expect(activityLog).not.toHaveBeenCalled();
}

describe("approveReview : porte à blanc", () => {
  it("porte retenue : refus lisible, aucune écriture, aucune publication, aucun journal", async () => {
    porteABlanc.mockResolvedValue(RETENUE);
    const r = await approveReview("rev-1");
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.message.startsWith("Retenue par la porte qualité : B07, B11, B11c")).toBe(true);
    aucuneEcriture();
  });

  it("avec une empreinte de texte vu : même refus avant toute écriture", async () => {
    porteABlanc.mockResolvedValue(RETENUE);
    const r = await approveReview("rev-1", undefined, "0".repeat(64));
    expect(r.ok).toBe(false);
    aucuneEcriture();
  });

  it("porte non retenue : comportement d'avant (écriture, publication enfilée, ok)", async () => {
    const r = await approveReview("rev-1");
    expect(r).toEqual({ ok: true });
    expect(reviewUpdateMany).toHaveBeenCalled();
    expect(queueAdd).toHaveBeenCalled();
  });
});

describe("approveReviewMalgreReserves / approveReviewMalgreScore : porte à blanc", () => {
  it("malgré les réserves : refus, aucune écriture", async () => {
    porteABlanc.mockResolvedValue(RETENUE);
    const r = await approveReviewMalgreReserves("rev-1", MOTIF, "0".repeat(64));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Retenue par la porte qualité");
    aucuneEcriture();
  });

  it("malgré le score : refus, aucune écriture", async () => {
    porteABlanc.mockResolvedValue(RETENUE);
    const r = await approveReviewMalgreScore("rev-1", MOTIF, true);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Retenue par la porte qualité");
    aucuneEcriture();
  });
});

describe("promoteToTier1 : porte à blanc", () => {
  it("porte retenue : refus lisible, aucune écriture, aucune publication enfilée", async () => {
    porteABlanc.mockResolvedValue(RETENUE);
    const r = await promoteToTier1("rev-1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("Retenue par la porte qualité");
    aucuneEcriture();
  });
});

describe("bulkApproveReviews : porte à blanc", () => {
  it("2 candidats dont 1 retenu : un seul approuvé, l'autre écarté", async () => {
    reviewFindMany.mockResolvedValue(
      ["r1", "r2"].map((id) => ({
        id,
        job: {
          id: `j-${id}`,
          contentType: "blog_from_rss",
          outputJsonRaw: { title: "Titre", bodyHtml: "<p>Texte neutre.</p>" },
          inputPayload: {},
          campaign: null,
        },
      })),
    );
    porteABlanc.mockImplementation(async (id: string) =>
      id === "r1" ? RETENUE : { retenue: false },
    );
    const r = await bulkApproveReviews(75, 50);
    expect(r.approved).toBe(1);
    type Appel = { where: { id: string }; data: { status?: string; reviewNotes?: string } };
    const appels = reviewUpdateMany.mock.calls.map((c) => c[0] as Appel);
    expect(appels.filter((a) => a.data.status === "approved").map((a) => a.where.id)).toEqual([
      "r2",
    ]);
    // C50 : la ligne écartée n'est jamais retirée en silence : son motif de fond s'écrit sur la fiche.
    const note = appels.find((a) => a.where.id === "r1" && a.data.reviewNotes);
    expect(note?.data.reviewNotes).toMatch(/^Retenu par la porte qualité : /);
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });
});
