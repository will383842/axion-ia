/**
 * @vitest-environment node
 */
// Constat 4 : un refus d'un geste de l'avenant est tracé (journal d'activité, motif neutre) et rendu à la fiche.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  journal: vi.fn(async () => ({})),
  proposer: vi.fn(),
  proposerAppel: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "3f2b8a52-5b3e-4c1a-9d1a-1d2c3e4f5a6b", role: "x" } })),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: m.journal } } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/auth/habilitations", () => ({
  peutEngager: () => true,
  estSuperAdmin: () => true,
}));
vi.mock("../proposition", () => ({
  proposerAvenantPage: m.proposer,
  retirerPropositionAvenantPage: vi.fn(),
}));
vi.mock("../proposition-appel", () => ({
  proposerAvenantAppel: m.proposerAppel,
  retirerPropositionAvenantAppel: vi.fn(),
  renvoyerConfirmationAvenantAppel: vi.fn(),
  enregistrerFinAvenantAppel: vi.fn(),
}));

import { proposerAvenantAppelAction } from "../console-actions-appel";
import { proposerAvenantPageAction } from "../console-actions";
import { ETAT_GESTE_INITIAL } from "../retour-geste-appel";

const ID = "7d6c1b52-0d3e-4c1a-9d1a-1d2c3e4f5a6b";
const fd = () => {
  const f = new FormData();
  f.set("apporteurId", ID);
  return f;
};

beforeEach(() => vi.clearAllMocks());

describe("refus des gestes de l'avenant", () => {
  it("avenant d'appel : le refus est tracé et le message rendu", async () => {
    m.proposerAppel.mockResolvedValue({ ok: false, message: "Renvoi échoué." });
    const r = await proposerAvenantAppelAction(ETAT_GESTE_INITIAL, fd());
    expect(r).toEqual({ etat: "refus", message: "Renvoi échoué." });
    expect(m.journal).toHaveBeenCalledWith({
      data: expect.objectContaining({ changes: expect.objectContaining({ issue: "refuse" }) }),
    });
  });
  it("avenant de la page : le refus est tracé et le message rendu à la fiche", async () => {
    m.proposer.mockResolvedValue({ ok: false, message: "Fonction éteinte." });
    const r = await proposerAvenantPageAction(ETAT_GESTE_INITIAL, fd());
    expect(r).toEqual({ etat: "refus", message: "Fonction éteinte." });
    expect(m.journal).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "apporteur_reseau.avenant_page_proposer",
        changes: { issue: "refuse" },
      }),
    });
  });
});
