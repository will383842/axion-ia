/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  admin: true,
  find: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  event: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/equipe-garde", () => ({
  exigerAdministrateur: async () => {
    if (!h.admin) throw new Error("forbidden");
    return { userId: "adm-1", role: "admin" };
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findUnique: h.find, updateMany: h.updateMany, update: h.update },
    teamMemberEvent: { create: h.event },
  },
}));

import { changerIssueDemande, noterRappelDemande } from "../demandes";

const ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-08T10:00:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.admin = true;
  h.find.mockResolvedValue({ memberId: "m1" });
  h.updateMany.mockResolvedValue({ count: 1 });
});

describe("gestes de la console des demandes [E3]", () => {
  it("refusés sans droit d'administrateur, avant tout accès base", async () => {
    h.admin = false;
    expect((await noterRappelDemande(ID, "joint", NOW)).ok).toBe(false);
    expect((await changerIssueDemande(ID, "devis", NOW)).ok).toBe(false);
    expect(h.find).not.toHaveBeenCalled();
  });
  it("« Noter le rappel » pose date, identifiant et issue, et écrit demande.rappel", async () => {
    const r = await noterRappelDemande(ID, "pas_joint", NOW);
    expect(r).toEqual({ ok: true, message: "Rappel noté." });
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: ID, rappelAxionAt: null },
      data: { rappelAxionAt: NOW, rappelAxionPar: "adm-1", rappelAxionIssue: "pas_joint" },
    });
    expect(h.event.mock.calls[0]![0].data).toMatchObject({
      action: "demande.rappel",
      actor: "adm-1",
      details: { demandeId: ID },
    });
  });
  it("un second rappel est refusé, sans événement", async () => {
    h.updateMany.mockResolvedValue({ count: 0 });
    expect((await noterRappelDemande(ID, "joint", NOW)).ok).toBe(false);
    expect(h.event).not.toHaveBeenCalled();
  });
  it("« Changer l'issue » : valeur fermée, issueAt posé, demande.issue écrit", async () => {
    expect((await changerIssueDemande(ID, "n'importe quoi", NOW)).ok).toBe(false);
    expect((await changerIssueDemande(ID, "commande", NOW)).ok).toBe(true);
    expect(h.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: { issue: "commande", issueAt: NOW },
    });
    expect(h.event.mock.calls[0]![0].data.action).toBe("demande.issue");
  });
  it("identifiant illisible refusé", async () => {
    expect((await noterRappelDemande("x", "joint", NOW)).ok).toBe(false);
  });
});
