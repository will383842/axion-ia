import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const ficheLue = vi.fn();
const fichesLues = vi.fn();
const ficheEcrite = vi.fn();
const queueAdd = vi.fn();
const porteABlanc = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    reviewQueue: {
      findUnique: (a: unknown) => ficheLue(a),
      findMany: (a: unknown) => fichesLues(a),
      updateMany: (a: unknown) => ficheEcrite(a),
    },
    contentGenConfig: { findUnique: async () => null },
    factCheckClaim: { findMany: async () => dementis },
    activityLog: { create: async () => ({}) },
    $transaction: async (fn: (t: unknown) => unknown) => fn(prisma),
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
vi.mock("@/server/content-gen/porte-qualite-a-blanc-io", () => ({
  porteABlancPourFiche: (...a: unknown[]) => porteABlanc(...a),
}));

import { approveReview, bulkApproveReviews, promoteToTier1 } from "../review";

const PRIX = "Notre audit IA coûte 3 500 € HT.";
let dementis: Array<{ claim: string }> = [];
let chaine: unknown;
let note: string | null = null;
const job = (corps = "<p>Texte neutre.</p>") => ({
  id: "job-1",
  status: "needs_review",
  contentType: "blog_from_title",
  qualityScore: 90,
  inputPayload: {},
  campaign: null,
  outputJsonRaw: { title: "Titre", bodyHtml: corps, ...(chaine === undefined ? {} : { chaine }) },
});
const fiche = (corps?: string) => ({ status: "pending", jobId: "job-1", job: job(corps) });
/** Lecture faite DANS la transaction : seule celle qui demande le type et la sortie, après écriture. */
const texteChangeApresVerrou = () => {
  ficheLue.mockImplementation(async () =>
    fiche(ficheEcrite.mock.calls.length > 0 ? `<p>${PRIX}</p>` : undefined),
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  dementis = [];
  chaine = undefined;
  note = null;
  authMock.mockResolvedValue({ user: { id: "u-1", email: "a@axion-ia.com", role: "editor" } });
  ficheLue.mockImplementation(async () => fiche());
  fichesLues.mockImplementation(async () => [{ id: "rev-1", reviewNotes: note, job: job() }]);
  ficheEcrite.mockResolvedValue({ count: 1 });
  queueAdd.mockResolvedValue({});
  porteABlanc.mockResolvedValue({ retenue: false });
});

const ecritures = () =>
  ficheEcrite.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);

describe("approbation groupée : relecture obligatoire", () => {
  it.each([
    ["vrai", { relectureObligatoire: true }],
    ["marque abîmée", { issue: "a_relire" }],
  ])("marque %s : jamais approuvé en lot, motif ajouté à la note", async (_n, marque) => {
    chaine = marque;
    note = "Note d'origine.";
    expect(await bulkApproveReviews(75, 5)).toMatchObject({ approved: 0 });
    expect(queueAdd).not.toHaveBeenCalled();
    expect(ecritures()).toHaveLength(1);
    expect(ecritures()[0]).toEqual({
      reviewNotes: expect.stringMatching(/^Note d'origine\.\nRelecture humaine obligatoire/),
    });
  });

  it("le motif n'est pas répété au passage suivant", async () => {
    chaine = { relectureObligatoire: true };
    await bulkApproveReviews(75, 5);
    note = ecritures()[0]!.reviewNotes as string;
    ficheEcrite.mockClear();
    await bulkApproveReviews(75, 5);
    expect(ficheEcrite).not.toHaveBeenCalled();
  });

  it("marque false : approuvé en lot", async () => {
    chaine = { issue: "a_relire", relectureObligatoire: false };
    expect(await bulkApproveReviews(75, 5)).toMatchObject({ approved: 1 });
  });
});

describe("approbation groupée : la note existante reste", () => {
  it.each([
    [
      "interdit",
      () =>
        fichesLues.mockImplementation(async () => [
          { id: "rev-1", reviewNotes: "Note d'origine.", job: job(`<p>${PRIX}</p>`) },
        ]),
    ],
    [
      "fait démenti",
      () => {
        dementis = [{ claim: "Fait faux." }];
        note = "Note d'origine.";
      },
    ],
  ])("%s : motif ajouté à la suite", async (_n, preparer) => {
    preparer();
    await bulkApproveReviews(75, 5);
    expect(ecritures()[0]!.reviewNotes).toMatch(/^Note d'origine\.\n./);
  });
});

describe("refus rejoué dans la transaction, sur le texte relu", () => {
  it.each([
    ["approbation normale", () => approveReview("rev-1")],
    ["promotion", () => promoteToTier1("rev-1")],
  ])("%s : texte devenu interdit après la lecture", async (_n, action) => {
    texteChangeApresVerrou();
    const r = await action();
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain(PRIX);
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("approbation groupée : texte devenu interdit", async () => {
    texteChangeApresVerrou();
    expect(await bulkApproveReviews(75, 5)).toMatchObject({ approved: 0 });
    expect(queueAdd).not.toHaveBeenCalled();
    expect(ecritures().at(-1)!.reviewNotes).toContain(PRIX);
  });
});
