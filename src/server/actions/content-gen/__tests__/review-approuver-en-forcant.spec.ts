// C52 — « Approuver quand même » : approuve ET publie en ignorant TOUTE la porte qualité (forme ET fond),
// jusqu'au worker (drapeau `forcer` dans la charge du job). Sans forcer, `approveReview` est inchangé.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const authMock = vi.fn();
const reviewFindUnique = vi.fn();
const reviewUpdateMany = vi.fn();
const activityLog = vi.fn();
const queueAdd = vi.fn();
const doctrine = vi.fn();
const porteABlanc = vi.fn();
const jobFindUnique = vi.fn();
const claimFindMany = vi.fn();
const journalTx = vi.fn();
const MOTIF = "Chiffres revus à la main avec la source.";

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewQueue: {
      findUnique: (a: unknown) => reviewFindUnique(a),
      updateMany: (a: unknown) => reviewUpdateMany(a),
    },
    $transaction: async (fn: (t: unknown) => Promise<unknown>) =>
      fn({
        reviewQueue: { updateMany: (a: unknown) => reviewUpdateMany(a) },
        contentGenJob: { findUnique: (a: unknown) => jobFindUnique(a) },
        factCheckClaim: { findMany: (a: unknown) => claimFindMany(a) },
        activityLog: { create: (a: unknown) => journalTx(a) },
      }),
  },
}));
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
  resumerViolations: (v: Array<{ code: string }>) => v.map((x) => x.code).join(", "),
}));
vi.mock("@/server/content-gen/porte-qualite-a-blanc-io", () => ({
  porteABlancPourFiche: (...a: unknown[]) => porteABlanc(...a),
}));

import { approveReview, approveReviewEnForcant } from "../review";
import {
  estApprobationForcee,
  notesApprobationForcee,
} from "@/server/content-gen/approbation-forcee";

const session = (role: string) => ({ user: { id: "u-1", email: "will@axion-ia.com", role } });
const fiche = (status = "pending") => ({
  status,
  job: { contentType: "blog_article", outputJsonRaw: { title: "T", bodyHtml: "<p>x</p>" } },
});
const retenue = (ids: string[]) => ({
  retenue: true as const,
  ids,
  message: `Retenue par la porte qualité : ${ids.join(", ")}. Rien n'est approuvé.`,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue(session("editor"));
  reviewFindUnique.mockResolvedValue(fiche());
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  queueAdd.mockResolvedValue({});
  doctrine.mockReturnValue([]);
  jobFindUnique.mockResolvedValue({ outputJsonRaw: fiche().job.outputJsonRaw });
  claimFindMany.mockResolvedValue([]);
  journalTx.mockResolvedValue({});
});

describe("approveReviewEnForcant (C52)", () => {
  it.each([
    ["forme (B11)", ["B11"]],
    ["fond (B03 prix, B06 doublon)", ["B03", "B06"]],
  ])(
    "approuve et publie une fiche retenue pour la %s, sans consulter la porte",
    async (_n, ids) => {
      porteABlanc.mockResolvedValue(retenue(ids));
      expect(await approveReviewEnForcant("rev-1", MOTIF)).toEqual({ ok: true });
      expect(porteABlanc).not.toHaveBeenCalled();
      const maj = reviewUpdateMany.mock.calls[0]![0] as {
        data: { status: string; reviewedBy: string; reviewNotes: string };
      };
      expect(maj.data).toMatchObject({ status: "approved", reviewedBy: "u-1" });
      expect(maj.data.reviewNotes).toMatch(
        /^Approuvé en forçant par l'admin le \d{2}\/\d{2}\/\d{4}$/,
      );
      expect(queueAdd).toHaveBeenCalledWith(
        "publish",
        { reviewQueueId: "rev-1", promoteToTier1: true, forcer: true },
        expect.anything(),
      );
      expect(journalTx.mock.calls[0]![0]).toMatchObject({
        data: {
          adminUserId: "u-1",
          action: "content-gen.review.approve-en-forcant",
          changes: { motif: MOTIF, userId: "u-1", le: expect.any(String), cibleId: "rev-1" },
        },
      });
    },
  );

  it("n'exige pas la note qualité : aucune condition de seuil dans l'écriture", async () => {
    await approveReviewEnForcant("rev-1", MOTIF);
    const where = (reviewUpdateMany.mock.calls[0]![0] as { where: { job: object } }).where;
    expect(JSON.stringify(where)).not.toMatch(/qualityScore/);
  });

  it("garde les refus qui ne sont pas la porte : déjà traitée, interdit de publication, texte changé", async () => {
    reviewFindUnique.mockResolvedValue(fiche("approved"));
    expect(await approveReviewEnForcant("rev-1", MOTIF)).toMatchObject({ ok: false });
    reviewFindUnique.mockResolvedValue(fiche());
    doctrine.mockReturnValue([{ code: "marque", champ: "title", extrait: "x" }]);
    expect(await approveReviewEnForcant("rev-1", MOTIF)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Interdit de publication/),
    });
    doctrine.mockReturnValue([]);
    expect(await approveReviewEnForcant("rev-1", MOTIF, "a".repeat(64))).toMatchObject({
      ok: false,
    });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it.each([
    ["absent", undefined],
    ["vide", ""],
    ["trop court", "trop bref"],
    ["fait d'espaces", "   ok        "],
    ["trop long", "x".repeat(501)],
  ])("motif %s : refusé, rien d'écrit", async (_n, motif) => {
    expect(await approveReviewEnForcant("rev-1", motif as string)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/motif/),
    });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
    expect(journalTx).not.toHaveBeenCalled();
  });

  it.each([
    [
      "avant publication",
      () =>
        jobFindUnique.mockResolvedValue({
          outputJsonRaw: {
            barrieresRelecture: [
              {
                code: "fact-check-claude",
                detail: {
                  contredites: 1,
                  constats: [{ statut: "refutee", affirmation: "80 % des PME" }],
                },
              },
            ],
          },
        }),
    ],
    ["après publication", () => claimFindMany.mockResolvedValue([{ claim: "80 % des PME" }])],
  ])("fait contredit (%s) : refusé même avec motif, et cité", async (_n, preparer) => {
    preparer();
    expect(await approveReviewEnForcant("rev-1", MOTIF)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/contredit « 80 % des PME »/),
    });
    expect(queueAdd).not.toHaveBeenCalled();
    expect(journalTx).not.toHaveBeenCalled();
  });

  it("contrôle d'accès : sans session ou en lecture seule, rien n'est écrit", async () => {
    authMock.mockResolvedValue(null);
    await expect(approveReviewEnForcant("rev-1", MOTIF)).rejects.toThrow();
    authMock.mockResolvedValue(session("reader"));
    await expect(approveReviewEnForcant("rev-1", MOTIF)).rejects.toThrow();
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("sans forcer : approveReview garde son comportement (la porte retient, rien d'écrit)", async () => {
    porteABlanc.mockResolvedValue(retenue(["B11"]));
    reviewFindUnique.mockResolvedValue({ job: { qualityScore: 90 } });
    expect(await approveReview("rev-1")).toMatchObject({ ok: false });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });
});

describe("worker de publication : ne re-bloque pas une revue forcée", () => {
  it("estApprobationForcee : seul le drapeau du job compte, jamais sans approbation humaine ni sur une note fabriquée", () => {
    const trace = notesApprobationForcee(new Date("2026-12-22T10:00:00Z"));
    expect(trace).toBe("Approuvé en forçant par l'admin le 22/12/2026");
    expect(estApprobationForcee({ forcer: true, reviewedBy: "u-1", reviewNotes: null })).toBe(true);
    // Note fabriquée par un éditeur via le champ libre d'approveReview : plus de forçage (Opus, #4462).
    expect(estApprobationForcee({ reviewedBy: "u-1", reviewNotes: trace })).toBe(false);
    expect(
      estApprobationForcee({ forcer: false, reviewedBy: "u-1", reviewNotes: trace.toUpperCase() }),
    ).toBe(false);
    expect(estApprobationForcee({ forcer: true, reviewedBy: null, reviewNotes: trace })).toBe(
      false,
    );
    expect(estApprobationForcee({ reviewedBy: "u-1", reviewNotes: "Approuvé" })).toBe(false);
  });

  it("le worker saute la porte point final et la quarantaine fact-check quand c'est forcé", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/content-publish-worker.ts"),
      "utf8",
    );
    expect(src).toMatch(/const forcee = estApprobationForcee\(/);
    expect(src).toMatch(/decisionFactCheck === "quarantaine" && !forcee/);
    expect(src).toMatch(/if \(!existingArticle && !forcee\) \{\s*\/\/ Les générateurs habituels/);
    // La porte de complétude (« citations externes insuffisantes », etc.) ne retient pas non plus une revue forcée.
    expect(src).toMatch(/enforced && !forcee && existingArticle\?\.status !== "published"/);
  });
});
