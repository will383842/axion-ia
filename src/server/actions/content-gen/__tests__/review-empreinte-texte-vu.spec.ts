import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewUpdateMany = vi.fn();
const reviewFindUnique = vi.fn();
const queueAdd = vi.fn();
const activityLog = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 })),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    reviewQueue: {
      updateMany: (a: unknown) => reviewUpdateMany(a),
      findUnique: (a: unknown) => reviewFindUnique(a),
    },
    contentGenConfig: { findUnique: async () => null },
    $transaction: (fn: (tx: unknown) => unknown) => fn(prisma),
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

import { approveReview } from "../review";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { lireIndexVersion } from "@/server/content-gen/correction/versions";

const TEXTE = { title: "Titre", bodyHtml: "<p>Texte vu.</p>", metaDescription: "m" };
const fiche = (sortie: unknown) => ({
  jobId: "job-1",
  status: "pending",
  job: { qualityScore: 80, status: "needs_review", outputJsonRaw: sortie },
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  authMock.mockResolvedValue({ user: { id: "a-1", email: "a@axion-ia.com", role: "admin" } });
  reviewUpdateMany.mockResolvedValue({ count: 1 });
  reviewFindUnique.mockResolvedValue(fiche(TEXTE));
  queueAdd.mockResolvedValue({});
});

describe("approveReview — empreinte du texte vu (correctif 2)", () => {
  it("texte changé depuis l'affichage : refus lisible, rien approuvé ni enfilé", async () => {
    const vue = empreinteSortie(TEXTE)!;
    reviewFindUnique.mockResolvedValue(fiche({ ...TEXTE, bodyHtml: "<p>Texte modifié.</p>" }));
    const r = await approveReview("rev-1", undefined, vue);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toMatch(/texte a changé/);
    expect(reviewUpdateMany).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
    expect(activityLog).not.toHaveBeenCalled();
  });

  it("empreinte illisible : refus", async () => {
    const r = await approveReview("rev-1", undefined, "pas-une-empreinte");
    expect(r).toMatchObject({ ok: false });
    expect(reviewUpdateMany).not.toHaveBeenCalled();
  });

  it("job non modifié : même empreinte à l'affichage et au clic, malgré les champs volatils", async () => {
    const vue = empreinteSortie(TEXTE)!;
    reviewFindUnique.mockResolvedValue(
      fiche({
        ...TEXTE,
        judgeIssues: ["x"],
        versionsPrecedentes: [{ enregistreeLe: "2026-12-18T10:00:00.000Z", sortie: {} }],
        barrieresRelecture: [{ code: "B01" }],
        verificationDepot: { finLe: "2026-12-19T10:00:00Z" },
      }),
    );
    const r = await approveReview("rev-1", undefined, vue);
    expect(r).toEqual({ ok: true });
    expect(reviewUpdateMany).toHaveBeenCalledTimes(1);
    expect(
      (reviewUpdateMany.mock.calls[0]![0] as { where: Record<string, unknown> }).where,
    ).toMatchObject({ id: "rev-1", status: "pending" });
  });

  it("sans empreinte : comportement d'avant (approuvé)", async () => {
    reviewFindUnique.mockResolvedValue(fiche({ ...TEXTE, bodyHtml: "<p>Autre.</p>" }));
    expect(await approveReview("rev-1")).toEqual({ ok: true });
    expect(reviewUpdateMany).toHaveBeenCalledTimes(1);
  });
});

describe("lireIndexVersion (correctif 3)", () => {
  it.each([null, undefined, "", "abc", "-1", "1.5", "1e2", " 2", "1234", 3])(
    "refuse %s (jamais 0 par défaut)",
    (v) => {
      expect(lireIndexVersion(v)).toBeNull();
    },
  );
  it.each([
    ["0", 0],
    ["4", 4],
    ["012", 12],
  ])("accepte %s", (v, n) => {
    expect(lireIndexVersion(v)).toBe(n);
  });
});
