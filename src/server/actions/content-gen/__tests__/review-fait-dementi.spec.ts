// AUD-L7b : un article dont un fait est DÉMENTI par la vérification ne s'approuve par aucun bouton.
// Les barrières ont ici la forme RÉELLE déjà en base : `{ code, libelle }`, sans `detail`.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fiches: {} as Record<string, unknown>,
  updateMany: vi.fn(),
  claims: vi.fn(),
  queueAdd: vi.fn(),
  journal: vi.fn(),
  activite: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u-1", email: "a@exemple.test", role: "super_admin" } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    reviewQueue: {
      findUnique: async (a: { where: { id: string } }) => h.fiches[a.where.id] ?? null,
      findMany: async () => Object.entries(h.fiches).map(([id, f]) => ({ id, ...(f as object) })),
      updateMany: (a: unknown) => h.updateMany(a),
    },
    contentGenJob: { update: vi.fn(), findUnique: vi.fn() },
    contentQualityVerdict: { findFirst: async () => null },
    contentGenConfig: { findUnique: async () => null },
    factCheckClaim: { findMany: (a: unknown) => h.claims(a) },
    activityLog: { create: (a: unknown) => h.journal(a) },
    $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: (...a: unknown[]) => h.queueAdd(...a),
    getJob: async () => null,
  })),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => h.activite(a),
}));
vi.mock("@/server/content-gen/quality/barrieres-publication", () => ({
  controlerSurfacePublication: () => [],
  resumerViolations: () => "",
}));
vi.mock("@/server/content-gen/porte-qualite-a-blanc-io", () => ({
  porteABlancPourFiche: async () => ({ retenue: false }),
}));

import {
  approveReview,
  approveReviewEnForcant,
  approveReviewMalgreReserves,
  approveReviewMalgreScore,
  bulkApproveReviews,
  promoteToTier1,
} from "../review";

const MOTIF = "Source vérifiée à la main ce jour.";

const REELLES: ReadonlyArray<[string, string]> = [
  [
    "fact-check-claude",
    "Fact-check par Claude : 2 affirmation(s) contredite(s), 0 non vérifiée(s) — article NON publié, relecture humaine",
  ],
  [
    "fidelite-kb",
    "Affirmations chiffrées ou juridiques à vérifier contre la base de connaissances (1 contredite(s), 0 non étayée(s))",
  ],
  [
    "fidelite-llm",
    "Contredit la base de connaissances (1 point(s)) : « 90 % des PME » — relecture humaine, article NON publié",
  ],
];

const fiche = (barrieres: unknown[] = []) => ({
  status: "pending",
  jobId: "job-1",
  reviewedBy: null,
  reviewedAt: null,
  promotedToTier1At: null,
  job: {
    id: "job-1",
    status: "needs_review",
    contentType: "blog_article",
    qualityScore: 90,
    inputPayload: {},
    campaign: null,
    outputBlogPostId: null,
    outputJsonRaw: { title: "T", bodyHtml: "<p>x</p>", barrieresRelecture: barrieres },
  },
});
const dementie = (i = 0) => fiche([{ code: REELLES[i]![0], libelle: REELLES[i]![1] }]);
const approbations = () =>
  h.updateMany.mock.calls
    .map((c) => c[0] as { where: { id: string }; data: { status?: string } })
    .filter((a) => a.data.status === "approved" || a.data.status === "promoted_t1")
    .map((a) => a.where.id);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.fiches = { "rev-1": fiche() };
  h.updateMany.mockResolvedValue({ count: 1 });
  h.claims.mockResolvedValue([]);
  h.queueAdd.mockResolvedValue({});
  h.journal.mockResolvedValue({});
});

const BOUTONS: ReadonlyArray<[string, () => Promise<{ ok: boolean; message?: string }>]> = [
  ["approveReview", () => approveReview("rev-1")],
  ["promoteToTier1", () => promoteToTier1("rev-1")],
  ["approveReviewEnForcant", () => approveReviewEnForcant("rev-1", MOTIF)],
  [
    "approveReviewMalgreReserves",
    () => approveReviewMalgreReserves("rev-1", "m".repeat(40), "a".repeat(64)),
  ],
  ["approveReviewMalgreScore", () => approveReviewMalgreScore("rev-1", "m".repeat(40), true)],
];

describe.each(BOUTONS)("%s et fait démenti", (_nom, bouton) => {
  it.each([0, 1, 2])("barrière réelle n° %i sans detail : refusé, rien d'écrit", async (i) => {
    h.fiches = { "rev-1": dementie(i) };
    expect(await bouton()).toMatchObject({
      ok: false,
      message: expect.stringContaining(REELLES[i]![1].slice(0, 40)),
    });
    expect(approbations()).toEqual([]);
    expect(h.queueAdd).not.toHaveBeenCalled();
  });

  it("fait « contradicted » dans FactCheckClaim : refusé, le fait est cité", async () => {
    h.claims.mockResolvedValue([{ claim: "Le marché a doublé." }]);
    expect(await bouton()).toMatchObject({
      ok: false,
      message: expect.stringContaining("« Le marché a doublé. »"),
    });
    expect(approbations()).toEqual([]);
    expect(h.queueAdd).not.toHaveBeenCalled();
  });
});

describe("article sain : approuvé comme avant", () => {
  const SAIN = [
    {
      code: "fact-check-claude",
      libelle: "Fact-check par Claude : 0 affirmation(s) contredite(s), 3 non vérifiée(s)",
    },
    { code: "fidelite-kb", libelle: "… (0 contredite(s), 2 non étayée(s))" },
    { code: "fidelite-llm", libelle: "Contrôle de fidélité par Claude indisponible (x)" },
  ];
  it.each(BOUTONS.slice(0, 3))("%s", async (_nom, bouton) => {
    h.fiches = { "rev-1": fiche(SAIN) };
    expect(await bouton()).toEqual({ ok: true });
    expect(approbations()).toEqual(["rev-1"]);
  });
});

describe("bulkApproveReviews et fait démenti", () => {
  it("écarte et compte l'article démenti, approuve les autres", async () => {
    h.fiches = { "rev-1": dementie(), "rev-2": fiche() };
    expect(await bulkApproveReviews(80, 20)).toEqual({ approved: 1, ecartesFaitDementi: 1 });
    expect(approbations()).toEqual(["rev-2"]);
  });

  it("aucun fait démenti : tout passe", async () => {
    h.fiches = { "rev-1": fiche(), "rev-2": fiche() };
    expect(await bulkApproveReviews(80, 20)).toEqual({ approved: 2, ecartesFaitDementi: 0 });
  });
});

describe("approveReviewEnForcant", () => {
  it("mise en file en échec : une ligne « annulé » au journal d'activité", async () => {
    h.queueAdd.mockRejectedValue(new Error("redis"));
    await expect(approveReviewEnForcant("rev-1", MOTIF)).rejects.toThrow();
    expect(h.activite).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content-gen.review.approve-en-forcant.annule" }),
    );
  });
});
