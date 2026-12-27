/**
 * Tests — Review queue server actions (review.ts)
 *
 * Couvre : approveReview, rejectReview, requestEdits, promoteToTier1,
 *          bulkApproveReviews, bulkRejectReviews, listReview, listReviewPaginated
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mocks hoisted ────────────────────────────────────────────────────────────

const authMock = vi.fn();
const reviewUpdateManyMock = vi.fn();
const reviewFindUniqueMock = vi.fn();
const reviewFindManyMock = vi.fn();
const reviewCountMock = vi.fn();
const reviewUpdateMock = vi.fn();
const jobUpdateMock = vi.fn();
const jobUpdateManyMock = vi.fn();
const transactionMock = vi.fn();
const activityLogMock = vi.fn();
const revalidatePathMock = vi.fn();
const queueAddMock = vi.fn();
// Fix 2026-08-15 (E4) — `requestEdits` interroge désormais la clé BullMQ avant
// d'enfiler (motif anti-zombie). null = aucun job existant → `add` direct.
// `(...args: unknown[])` côté mock exige une signature à paramètres rest, sinon
// TypeScript refuse l'expansion (TS2556).
const queueGetJobMock = vi.fn(async (..._args: unknown[]) => null);

import { avecCorps, avecCorpsListe } from "./corps-neutre";

vi.mock("@/auth", () => ({ auth: () => authMock() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    factCheckClaim: { findMany: async () => [] },
    reviewQueue: {
      updateMany: (args: unknown) => reviewUpdateManyMock(args),
      findUnique: async (args: unknown) => avecCorps(await reviewFindUniqueMock(args)),
      findMany: async (args: unknown) => avecCorpsListe(await reviewFindManyMock(args)),
      count: (args: unknown) => reviewCountMock(args),
      update: (args: unknown) => reviewUpdateMock(args),
    },
    contentGenJob: {
      update: (args: unknown) => jobUpdateMock(args),
      updateMany: (args: unknown) => jobUpdateManyMock(args),
    },
    // Réglages de la boucle qualité lus par requestEdits : aucune ligne = défauts.
    contentGenConfig: { findUnique: async () => null },
    $transaction: (ops: unknown) => transactionMock(ops),
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePathMock(p) }));

vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: (...args: unknown[]) => queueAddMock(...args),
    // Fix 2026-08-15 (E4) — requis par le motif remove-then-enqueue de requestEdits.
    getJob: (...args: unknown[]) => queueGetJobMock(...args),
  })),
}));

vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (...args: unknown[]) => activityLogMock(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({
    allowed: true,
    count: 1,
    remaining: 59,
    resetAt: Date.now() + 60_000,
  })),
}));

import {
  approveReview,
  rejectReview,
  requestEdits,
  promoteToTier1,
  bulkApproveReviews,
  bulkRejectReviews,
  listReview,
  listReviewPaginated,
} from "../review";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const ADMIN_SESSION = {
  user: { id: "admin-1", email: "admin@axion-ia.com", role: "admin" },
};

function makeReviewRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "rev-1",
    jobId: "job-1",
    status: "pending",
    reviewedBy: null,
    reviewNotes: null,
    reviewedAt: null,
    promotedToTier1At: null,
    createdAt: new Date("2026-05-01T00:00:00Z"),
    job: {
      contentType: "blog_article",
      anchorVilleSlug: "paris",
      qualityScore: 80,
      seoScore: 75,
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue(ADMIN_SESSION);
  reviewUpdateManyMock.mockResolvedValue({ count: 1 });
  // Fix 2026-08-15 (E4) — `requestEdits` lit désormais `job.qualityScore` +
  // `job.qualityImprovementAttempts` pour construire le payload/jobId de la
  // boucle qualité.
  reviewFindUniqueMock.mockResolvedValue({
    jobId: "job-1",
    status: "pending",
    job: { qualityScore: 80, qualityImprovementAttempts: 0 },
  });
  reviewFindManyMock.mockResolvedValue([makeReviewRow()]);
  reviewCountMock.mockResolvedValue(1);
  jobUpdateMock.mockResolvedValue({ id: "job-1" });
  activityLogMock.mockResolvedValue(undefined);
  revalidatePathMock.mockReturnValue(undefined);
  queueAddMock.mockResolvedValue({ id: "bull-1" });
  // $transaction: execute each item if it's a promise (array form)
  // Forme tableau (opérations déjà lancées) ou fonction (transaction interactive).
  transactionMock.mockImplementation(async (ops: unknown) => {
    if (typeof ops === "function") {
      return (ops as (tx: unknown) => Promise<unknown>)({
        reviewQueue: {
          updateMany: (args: unknown) => reviewUpdateManyMock(args),
          findUnique: async (args: unknown) => avecCorps(await reviewFindUniqueMock(args)),
          findMany: async (args: unknown) => avecCorpsListe(await reviewFindManyMock(args)),
        },
        contentGenJob: {
          update: (args: unknown) => jobUpdateMock(args),
          updateMany: (args: unknown) => jobUpdateManyMock(args),
        },
      });
    }
    for (const op of ops as unknown[]) await op;
    return undefined;
  });
});

// ─── approveReview ────────────────────────────────────────────────────────────

describe("approveReview", () => {
  it("appelle updateMany avec status=approved et userId admin", async () => {
    await approveReview("rev-1");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = reviewUpdateManyMock.mock.calls[0] as [{ where: any; data: any }];
    expect(call[0].where).toMatchObject({ id: "rev-1", status: "pending" });
    expect(call[0].data.status).toBe("approved");
    expect(call[0].data.reviewedBy).toBe("admin-1");
  });

  it("approbation manuelle d'un contenu Journée IA : reste possible (publié)", async () => {
    reviewFindUniqueMock.mockResolvedValue({
      id: "rev-ia",
      status: "pending",
      job: { outputJsonRaw: { bodyHtml: "<p>La Journée IA à 1 490 € HT</p>" } },
    });
    await approveReview("rev-ia");
    const call = reviewUpdateManyMock.mock.calls[0] as [
      { data: { status: string; reviewedBy: string } },
    ];
    expect(call[0].data.status).toBe("approved");
    expect(call[0].data.reviewedBy).toBe("admin-1");
    expect(queueAddMock).toHaveBeenCalled();
  });

  it("un job publish terminé (renvoi en relecture) est retiré avant le nouvel ajout", async () => {
    const remove = vi.fn(async () => undefined);
    queueGetJobMock.mockResolvedValueOnce({ getState: async () => "completed", remove } as never);
    await approveReview("rev-ia");
    expect(remove).toHaveBeenCalledTimes(1);
    expect(queueAddMock).toHaveBeenCalledWith(
      "publish",
      expect.anything(),
      expect.objectContaining({ jobId: "publish-rev-ia" }),
    );
  });

  it("échec de queue.add : la fiche revient pending et l'erreur remonte", async () => {
    queueAddMock.mockRejectedValueOnce(new Error("redis down"));
    await expect(approveReview("rev-1")).rejects.toThrow("publication_non_enfilee");
    expect(reviewUpdateManyMock).toHaveBeenCalledTimes(2);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [approbation, compensation] = reviewUpdateManyMock.mock.calls.map((c) => c[0] as any);
    expect(compensation.where).toEqual({
      id: "rev-1",
      status: "approved",
      reviewedBy: "admin-1",
      reviewedAt: approbation.data.reviewedAt,
    });
    expect(compensation.data).toEqual({
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: null,
    });
    expect(activityLogMock).not.toHaveBeenCalled();
  });

  it("la compensation échoue elle-même : l'erreur publication_non_enfilee remonte quand même", async () => {
    queueAddMock.mockRejectedValueOnce(new Error("redis down"));
    reviewUpdateManyMock
      .mockResolvedValueOnce({ count: 1 })
      .mockRejectedValueOnce(new Error("base en panne"));
    await expect(approveReview("rev-1")).rejects.toThrow("publication_non_enfilee");
  });

  it("compensation gardée sur reviewedAt : une fiche réapprouvée entre-temps n'est pas touchée", async () => {
    queueAddMock.mockRejectedValueOnce(new Error("redis down"));
    // La garde ne trouve rien (autre reviewedAt) : count 0 pour la compensation.
    reviewUpdateManyMock.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(approveReview("rev-1")).rejects.toThrow("publication_non_enfilee");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const compensation = reviewUpdateManyMock.mock.calls[1]![0] as any;
    expect(compensation.where.reviewedAt).toBeInstanceOf(Date);
    expect(compensation.where.status).toBe("approved");
  });

  it("double clic : second appel refusé (renvoyé), un seul job enfilé", async () => {
    reviewUpdateManyMock.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    reviewFindUniqueMock.mockResolvedValue({ status: "approved" });
    await approveReview("rev-1");
    expect(await approveReview("rev-1")).toMatchObject({ ok: false });
    expect(queueAddMock).toHaveBeenCalledTimes(1);
  });

  it("throw si pas de session admin", async () => {
    authMock.mockResolvedValue(null);
    await expect(approveReview("rev-1")).rejects.toThrow("unauthorized");
  });

  it("renvoie un refus si count=0", async () => {
    reviewUpdateManyMock.mockResolvedValue({ count: 0 });
    reviewFindUniqueMock.mockResolvedValue({ status: "approved" });
    expect(await approveReview("rev-1")).toMatchObject({ ok: false });
  });

  it("throw ZodError si id vide", async () => {
    await expect(approveReview("")).rejects.toThrow();
  });

  it("appelle revalidatePath après approbation", async () => {
    await approveReview("rev-1");
    expect(revalidatePathMock).toHaveBeenCalled();
  });

  it("appelle logActivity avec action approve", async () => {
    await approveReview("rev-1", "looks good");
    expect(activityLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content-gen.review.approve" }),
    );
  });
});

// ─── rejectReview ─────────────────────────────────────────────────────────────

describe("rejectReview", () => {
  it("appelle updateMany avec status=rejected", async () => {
    await rejectReview("rev-1", "contenu trop court ici");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = reviewUpdateManyMock.mock.calls[0] as [{ where: any; data: any }];
    expect(call[0].data.status).toBe("rejected");
    expect(call[0].where).toMatchObject({ id: "rev-1", status: "pending" });
  });

  it("throw si notes trop courtes (<5 chars)", async () => {
    await expect(rejectReview("rev-1", "ok")).rejects.toThrow("notes_required");
  });

  it("renvoie un refus si count=0", async () => {
    reviewUpdateManyMock.mockResolvedValue({ count: 0 });
    reviewFindUniqueMock.mockResolvedValue({ status: "rejected" });
    expect(await rejectReview("rev-1", "notes suffisamment longues")).toMatchObject({
      ok: false,
    });
  });

  it("appelle logActivity avec action reject", async () => {
    await rejectReview("rev-1", "trop court et mal formaté");
    expect(activityLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content-gen.review.reject" }),
    );
  });

  it("A-P2-04 — aligne le ContentGenJob en cancelled (anti-orphelin)", async () => {
    await rejectReview("rev-1", "contenu rejete definitivement");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = jobUpdateManyMock.mock.calls[0] as [{ where: any; data: any }];
    expect(call[0].data.status).toBe("cancelled");
    expect(call[0].where.reviewQueue).toMatchObject({ id: "rev-1" });
  });
});

// ─── requestEdits ─────────────────────────────────────────────────────────────

describe("requestEdits", () => {
  beforeEach(() => jobUpdateManyMock.mockResolvedValue({ count: 1 }));

  it("appelle $transaction pour update review + job", async () => {
    await requestEdits("rev-1", "veuillez ajouter plus de détails concrets");
    expect(transactionMock).toHaveBeenCalled();
  });

  it("refus lisible (sans exception) si comment trop court (<10 chars)", async () => {
    // 8 chars — below the 10-char minimum enforced after Zod
    expect(await requestEdits("rev-1", "court123")).toMatchObject({ ok: false });
  });

  it("throw review_not_found si review introuvable", async () => {
    reviewFindUniqueMock.mockResolvedValue(null);
    await expect(requestEdits("rev-1", "commentaire suffisamment long")).rejects.toThrow(
      "review_not_found",
    );
  });

  it("renvoie un refus si la review est déjà traitée", async () => {
    reviewFindUniqueMock.mockResolvedValue({ jobId: "job-1", status: "approved" });
    expect(await requestEdits("rev-1", "commentaire suffisamment long")).toMatchObject({
      ok: false,
    });
  });

  it("appelle logActivity avec action request-edits", async () => {
    await requestEdits("rev-1", "merci d'ajouter des sources et de reformuler l'intro");
    expect(activityLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content-gen.review.request-edits" }),
    );
  });
});

// ─── promoteToTier1 ───────────────────────────────────────────────────────────

describe("promoteToTier1", () => {
  it("envoi raté : retour en attente, job en relecture, erreur publication_non_enfilee", async () => {
    queueAddMock.mockRejectedValueOnce(new Error("redis down"));
    await expect(promoteToTier1("rev-1")).rejects.toThrow("publication_non_enfilee");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const compensation = reviewUpdateManyMock.mock.calls.map((c) => c[0] as any).at(-1);
    expect(compensation.where.status).toBe("promoted_t1");
    expect(compensation.data).toMatchObject({ status: "pending", promotedToTier1At: null });
    // Promotion depuis « pending » restaurée : le job repart de « publishing » (garde), pas d'ailleurs.
    expect(jobUpdateManyMock).toHaveBeenLastCalledWith({
      where: { id: "job-1", status: "publishing" },
      data: { status: "needs_review" },
    });
    expect(activityLogMock).not.toHaveBeenCalled();
  });

  it("appelle updateMany avec status=promoted_t1", async () => {
    reviewFindUniqueMock
      .mockResolvedValueOnce({ jobId: "job-1", status: "pending" }) // pour le findUnique post-update
      .mockResolvedValueOnce({ jobId: "job-1" }); // pour récupérer jobId après
    await promoteToTier1("rev-1");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = reviewUpdateManyMock.mock.calls[0] as [{ data: any }];
    expect(call[0].data.status).toBe("promoted_t1");
    expect(call[0].data.promotedToTier1At).toBeInstanceOf(Date);
  });

  it("renvoie un refus si count=0", async () => {
    reviewUpdateManyMock.mockResolvedValue({ count: 0 });
    reviewFindUniqueMock.mockResolvedValue({ status: "rejected" });
    expect(await promoteToTier1("rev-1")).toMatchObject({ ok: false });
  });

  it("appelle logActivity avec action promote-tier1", async () => {
    reviewFindUniqueMock.mockResolvedValue({ jobId: "job-1" });
    await promoteToTier1("rev-1");
    expect(activityLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content-gen.review.promote-tier1" }),
    );
  });
});

// ─── bulkApproveReviews ───────────────────────────────────────────────────────

describe("bulkApproveReviews", () => {
  it("minScore=0 est relevé au seuil de la boucle (jamais d'approbation de masse sous le seuil)", async () => {
    reviewFindManyMock.mockResolvedValue([]);
    await bulkApproveReviews(0, 50);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where = (reviewFindManyMock.mock.calls[0]![0] as any).where;
    expect(where.job.qualityScore.gte).toBeGreaterThanOrEqual(75);
  });

  it("envoi raté : la fiche revient en attente et n'est pas comptée approuvée", async () => {
    reviewFindManyMock.mockResolvedValue([{ id: "rev-1", job: { id: "job-1" } }]);
    queueAddMock.mockRejectedValueOnce(new Error("redis down"));
    const result = await bulkApproveReviews(75, 50);
    expect(result.approved).toBe(0);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const compensation = reviewUpdateManyMock.mock.calls.map((c) => c[0] as any).at(-1);
    expect(compensation.where.status).toBe("approved");
    expect(compensation.data).toMatchObject({ status: "pending", reviewedBy: null });
  });

  it("retourne { approved: N } après upsert en boucle", async () => {
    reviewFindManyMock.mockResolvedValue([
      { id: "rev-1", job: { id: "job-1" } },
      { id: "rev-2", job: { id: "job-2" } },
    ]);
    reviewUpdateMock.mockResolvedValue({ id: "rev-1" });
    const result = await bulkApproveReviews(75, 50);
    expect(result.approved).toBe(2);
  });

  it("plafonne le passage à 20 fiches, même si on en demande 500", async () => {
    reviewFindManyMock.mockResolvedValue([]);
    await bulkApproveReviews(75, 500);
    expect(reviewFindManyMock.mock.calls[0]?.[0]).toMatchObject({ take: 20 });
  });

  it("throw ZodError si minScore hors [0,100]", async () => {
    await expect(bulkApproveReviews(150)).rejects.toThrow();
  });

  it("Journée IA : note 95 + mention → jamais approuvée en groupe (reste en attente)", async () => {
    reviewFindManyMock.mockResolvedValue([
      {
        id: "rev-ia",
        job: {
          id: "job-ia",
          contentType: "blog_article",
          outputJsonRaw: { title: "T", bodyHtml: "<p>Réservez la Journée IA.</p>" },
          inputPayload: {},
          campaign: null,
        },
      },
      {
        id: "rev-ok",
        job: {
          id: "job-ok",
          contentType: "blog_article",
          outputJsonRaw: { title: "T", bodyHtml: "<p>Audit IA pour PME.</p>" },
          inputPayload: {},
          campaign: null,
        },
      },
    ]);
    const result = await bulkApproveReviews(75);
    expect(result.approved).toBe(1);
    const ids = reviewUpdateManyMock.mock.calls.map(
      (c) => (c[0] as { where: { id: string } }).where.id,
    );
    expect(ids).toEqual(["rev-ok"]);
  });

  it("Plan 365 : un job d'origine plan365 n'est jamais approuvé en lot (D1)", async () => {
    reviewFindManyMock.mockResolvedValue([
      {
        id: "rev-plan",
        job: {
          id: "job-plan",
          contentType: "blog_from_title",
          outputJsonRaw: { title: "T", bodyHtml: "<p>Texte neutre.</p>" },
          inputPayload: { plan365: { id: "E01" } },
          campaign: null,
        },
      },
      {
        id: "rev-ok",
        job: {
          id: "job-ok",
          contentType: "blog_article",
          outputJsonRaw: { title: "T", bodyHtml: "<p>Audit IA pour PME.</p>" },
          inputPayload: {},
          campaign: null,
        },
      },
    ]);
    const result = await bulkApproveReviews(0);
    expect(result.approved).toBe(1);
    const ids = reviewUpdateManyMock.mock.calls.map(
      (c) => (c[0] as { where: { id: string } }).where.id,
    );
    expect(ids).toEqual(["rev-ok"]);
  });

  it("Journée IA : rattachée à une campagne Journée IA → pas approuvée en groupe", async () => {
    reviewFindManyMock.mockResolvedValue([
      {
        id: "rev-camp",
        job: {
          id: "job-camp",
          contentType: "blog_article",
          outputJsonRaw: { title: "T", bodyHtml: "<p>Texte neutre.</p>" },
          inputPayload: {},
          campaign: { name: "Campagne Journée IA" },
        },
      },
    ]);
    const result = await bulkApproveReviews(75);
    expect(result.approved).toBe(0);
    expect(reviewUpdateManyMock).not.toHaveBeenCalled();
  });

  it("appelle logActivity bulk-approve", async () => {
    reviewFindManyMock.mockResolvedValue([{ id: "rev-1", job: { id: "job-1" } }]);
    reviewUpdateMock.mockResolvedValue({ id: "rev-1" });
    await bulkApproveReviews(75);
    expect(activityLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content-gen.review.bulk-approve" }),
    );
  });
});

// ─── bulkRejectReviews ────────────────────────────────────────────────────────

describe("bulkRejectReviews", () => {
  it("retourne { rejected: 0 } si aucun candidat", async () => {
    reviewFindManyMock.mockResolvedValue([]);
    const result = await bulkRejectReviews(50);
    expect(result.rejected).toBe(0);
  });

  it("appelle updateMany avec ids des candidats", async () => {
    reviewFindManyMock.mockResolvedValue([{ id: "rev-1" }, { id: "rev-2" }]);
    reviewUpdateManyMock.mockResolvedValue({ count: 2 });
    jobUpdateManyMock.mockResolvedValue({ count: 2 });
    const result = await bulkRejectReviews(50);
    expect(result.rejected).toBe(2);
  });
});

// ─── listReview / listReviewPaginated ─────────────────────────────────────────

describe("listReview", () => {
  it("retourne les rows mappées depuis prisma.findMany", async () => {
    const rows = await listReview();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe("rev-1");
    expect(rows[0]!.jobContentType).toBe("blog_article");
  });

  it("filtre par status si fourni", async () => {
    await listReview("pending");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = reviewFindManyMock.mock.calls[0] as [{ where: any }];
    expect(call[0].where).toMatchObject({ status: "pending" });
  });
});

describe("listReviewPaginated", () => {
  it("retourne total, page, totalPages, rows", async () => {
    reviewCountMock.mockResolvedValue(55);
    reviewFindManyMock.mockResolvedValue([makeReviewRow()]);
    const result = await listReviewPaginated(undefined, 1);
    expect(result.total).toBe(55);
    expect(result.page).toBe(1);
    expect(result.totalPages).toBe(2); // 55/50 = 2 pages
    expect(result.rows).toHaveLength(1);
  });
});
