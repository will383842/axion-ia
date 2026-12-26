/** Action « Corriger un passage » : mêmes droits que l'approbation, fiche en attente seulement. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";

const m = vi.hoisted(() => ({
  role: "admin",
  fiche: null as unknown,
  verrou: 1,
  review: vi.fn(async (_a: unknown) => ({ count: m.verrou })),
  job: vi.fn(async (_a: unknown) => ({ count: 1 })),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    reviewQueue: { findUnique: async () => m.fiche, updateMany: m.review },
    contentGenJob: { updateMany: m.job },
    $transaction: async (fn: (t: unknown) => unknown) => fn(prisma),
  };
  return { prisma };
});
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", email: "a@b.c", role: m.role }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { corrigerPassageRelecture } from "../corriger-passage";

const ID = "3f1c2b9e-6a4d-4c8e-9b1a-2d3e4f5a6b7c";
const SORTIE = {
  title: "T",
  bodyHtml: "<p>Ancienne phrase.</p>",
  chaine: { issue: "a_relire", relectureObligatoire: true },
};
const fiche = (plus: Record<string, unknown> = {}, job: Record<string, unknown> = {}) => ({
  status: "pending",
  jobId: "j1",
  reviewNotes: "note d'avant",
  job: {
    status: "needs_review",
    contentType: "blog_from_title",
    outputJsonRaw: SORTIE,
    outputBlogPostId: null,
    ...job,
  },
  ...plus,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.role = "admin";
  m.verrou = 1;
  m.fiche = fiche();
});

const appeler = (empreinte?: string) =>
  corrigerPassageRelecture(ID, "Ancienne phrase.", "Neuve.", undefined, empreinte);

describe("corrigerPassageRelecture", () => {
  it("écrit le texte corrigé, garde l'ancien dans les notes, laisse la fiche en attente", async () => {
    expect(await appeler(empreinteSortie(SORTIE)!)).toMatchObject({ ok: true });
    expect(m.job).toHaveBeenCalledWith({
      where: { id: "j1", status: "needs_review" },
      data: {
        outputJsonRaw: expect.objectContaining({
          bodyHtml: "<p>Neuve.</p>",
          chaine: SORTIE.chaine,
        }),
      },
    });
    const ecrit = m.review.mock.calls[0]![0] as { where: unknown; data: Record<string, string> };
    expect(ecrit.where).toEqual({ id: ID, status: "pending" });
    expect(ecrit.data["reviewNotes"]).toContain("note d'avant");
    expect(ecrit.data["reviewNotes"]).toContain("« Ancienne phrase. »");
    expect(ecrit.data["status"]).toBeUndefined();
  });

  it("rôle en lecture seule : rien", async () => {
    m.role = "reader";
    expect(await appeler()).toMatchObject({ ok: false });
    expect(m.job).not.toHaveBeenCalled();
  });

  it.each([
    ["fiche déjà décidée", fiche({ status: "approved" }), undefined],
    ["réécriture en cours", fiche({}, { status: "quality_improving" }), undefined],
    ["article déjà créé", fiche({}, { outputBlogPostId: "a1" }), undefined],
    ["texte changé depuis l'affichage", fiche(), "0".repeat(64)],
  ])("%s : refus", async (_nom, f, empreinte) => {
    m.fiche = f;
    expect(await appeler(empreinte)).toMatchObject({ ok: false });
    expect(m.job).not.toHaveBeenCalled();
  });

  it("décidée pendant la correction : rien n'est écrit sur le job", async () => {
    m.verrou = 0;
    expect(await appeler()).toMatchObject({ ok: false });
    expect(m.job).not.toHaveBeenCalled();
  });
});
