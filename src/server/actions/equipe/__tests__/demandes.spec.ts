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

import { changerIssueDemande, noterRappelDemande, reprendreLaMainDemande } from "../demandes";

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
      select: { id: true },
    });
    expect(h.event.mock.calls[0]![0].data.action).toBe("demande.issue");
  });
  it("identifiant illisible refusé", async () => {
    expect((await noterRappelDemande("x", "joint", NOW)).ok).toBe(false);
  });
});

describe("« Reprendre la main » et second rappel [DEM-1i]", () => {
  const FUTUR = new Date("2026-12-08T12:00:00.000Z");
  it("refusé sans droit d'administrateur", async () => {
    h.admin = false;
    expect((await reprendreLaMainDemande(ID, NOW)).ok).toBe(false);
    expect(h.find).not.toHaveBeenCalled();
  });
  it("écrit le motif « will » et l'identifiant de l'administrateur", async () => {
    h.find.mockResolvedValue({ memberId: "m1", fenetreRappelFinAt: FUTUR });
    const r = await reprendreLaMainDemande(ID, NOW);
    expect(r).toEqual({ ok: true, message: "C'est à Axion-IA.com de rappeler ce client." });
    expect(h.updateMany).toHaveBeenCalledWith({
      where: {
        id: ID,
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        AND: [{ OR: [{ regime: null }, { regime: { not: "appel_v4" } }] }],
      },
      data: { repriseAt: NOW, repriseMotif: "will", reprisePar: "adm-1" },
    });
    expect(h.event.mock.calls[0]![0].data).toMatchObject({
      action: "demande.reprise",
      actor: "adm-1",
    });
  });
  it("refusé hors fenêtre (échue ou absente)", async () => {
    h.find.mockResolvedValue({
      memberId: "m1",
      fenetreRappelFinAt: new Date("2026-12-08T09:00:00.000Z"),
    });
    expect((await reprendreLaMainDemande(ID, NOW)).ok).toBe(false);
    h.find.mockResolvedValue({ memberId: "m1", fenetreRappelFinAt: null });
    expect((await reprendreLaMainDemande(ID, NOW)).ok).toBe(false);
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it.each(["appel_v4", "regime_futur"])(
    "régime %s : refusé nettement, même avec une fenêtre en cours, aucune écriture",
    async (regime) => {
      h.find.mockResolvedValue({ memberId: "m1", fenetreRappelFinAt: FUTUR, regime });
      expect((await reprendreLaMainDemande(ID, NOW)).ok).toBe(false);
      expect(h.updateMany).not.toHaveBeenCalled();
    },
  );
  it("refusé quand l'écriture ne change aucune ligne (déjà reprise ou rappelée)", async () => {
    h.find.mockResolvedValue({ memberId: "m1", fenetreRappelFinAt: FUTUR });
    h.updateMany.mockResolvedValue({ count: 0 });
    expect((await reprendreLaMainDemande(ID, NOW)).ok).toBe(false);
  });
  it("« joint » après « pas joint » met l'issue à jour une seule fois", async () => {
    h.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    expect((await noterRappelDemande(ID, "joint", NOW)).ok).toBe(true);
    expect(h.updateMany).toHaveBeenLastCalledWith({
      where: { id: ID, rappelAxionIssue: "pas_joint" },
      data: { rappelAxionIssue: "joint" },
    });
    h.updateMany.mockResolvedValue({ count: 0 });
    expect((await noterRappelDemande(ID, "joint", NOW)).ok).toBe(false);
    expect((await noterRappelDemande(ID, "pas_joint", NOW)).ok).toBe(false);
  });
});
