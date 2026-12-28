import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: { user: { id: "u", role: "super_admin" } } }));
vi.mock("@/auth", () => ({ auth: vi.fn(async () => h.session) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const boom = () => Promise.reject(new Error("connexion postgres://user:mdp@hote/base refusée"));
  return {
    prisma: {
      pieceApporteur: { findFirst: boom },
      apporteurReseau: { findUnique: boom, update: boom, updateMany: boom },
      submission: { findMany: boom },
      activityLog: { create: boom },
    },
  };
});

import * as actions from "../actions-apporteurs";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID2 = "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => vi.clearAllMocks());

async function sansFuite(p: Promise<unknown>) {
  const r = (await p) as { ok: boolean; message: string };
  expect(r.ok).toBe(false);
  expect(r.message).toMatch(/\S{3}/);
  expect(r.message).not.toMatch(/postgres|mdp|hote|refusée/);
  expect(r.message).not.toMatch(/connexion perdue/i);
}

describe("actions de la console des apporteurs : une panne rend un message exact, sans détail", () => {
  it("jugerPieceAction", () =>
    sansFuite(
      actions.jugerPieceAction({ apporteurId: ID, pieceId: ID2, verdict: "conforme", motif: null }),
    ));
  it("enregistrerNoteAction", () =>
    sansFuite(actions.enregistrerNoteAction({ apporteurId: ID, note: "x", noteLue: null })));
  it("rattacherParrainAction", () =>
    sansFuite(actions.rattacherParrainAction({ apporteurId: ID, parrainId: ID2 })));
  it("rechercherCandidatsApporteursAction", () =>
    sansFuite(actions.rechercherCandidatsApporteursAction("martin")));
  it("deposerPieceAdminAction (formulaire invalide ou panne : jamais une exception)", async () => {
    const fd = new FormData();
    fd.set("id", ID);
    fd.set("type", "rib");
    fd.set("fichier", new File(["x"], "a.pdf", { type: "application/pdf" }));
    const r = (await actions.deposerPieceAdminAction(fd)) as { ok: boolean; message: string };
    expect(r.ok).toBe(false);
    expect(r.message).not.toMatch(/postgres|mdp/);
  });
});
