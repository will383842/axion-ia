import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  exiger: vi.fn(),
  trouver: vi.fn(),
  demander: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/equipe-garde", () => ({ exigerAdministrateur: h.exiger }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: h.trouver } } }));
vi.mock("@/server/equipe/chef/demander", () => ({ demanderPreparation: h.demander }));

import { demanderCorrectionAuxAgents } from "../correction-agents";

const ID = "6f1c2f5e-3a52-4c8e-9a47-0f2f5b2e9a11";
const VERSION = "2026-12-10T10:00:00.000Z";
const FICHE = {
  id: ID,
  status: "a_valider",
  apporteurReseauId: "d1",
  updatedAt: new Date(VERSION),
};

beforeEach(() => {
  h.exiger.mockReset().mockResolvedValue({ userId: "admin1", role: "admin" });
  h.trouver.mockReset().mockResolvedValue(FICHE);
  h.demander.mockReset().mockResolvedValue({ ok: true, id: "chef1" });
});

describe("demanderCorrectionAuxAgents (lot 5)", () => {
  it("non-administrateur : refusé AVANT toute lecture de la base, rien n'est demandé", async () => {
    h.exiger.mockRejectedValue(new Error("forbidden"));
    expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("acces");
    expect(h.trouver).not.toHaveBeenCalled();
    expect(h.demander).not.toHaveBeenCalled();
  });

  it("identifiant invalide : refusé sans lecture (pas d'IDOR par chaîne forgée)", async () => {
    expect(await demanderCorrectionAuxAgents("pas-un-uuid", VERSION)).toBe("invalide");
    expect(h.trouver).not.toHaveBeenCalled();
    expect(h.demander).not.toHaveBeenCalled();
  });

  it("administrateur, fiche à valider : la préparation est demandée, tracée sous l'administrateur", async () => {
    expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("ok");
    expect(h.demander).toHaveBeenCalledWith({
      memberId: ID,
      origine: "correction_console",
      demandePar: "admin1",
      updatedAt: new Date(VERSION),
    });
  });

  it("une fiche qui n'est pas à valider (déjà publiée, déjà repartie) : rien n'est demandé", async () => {
    for (const status of ["publie", "en_preparation", "brouillon"]) {
      h.trouver.mockResolvedValue({ ...FICHE, status });
      expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("pas_a_valider");
    }
    expect(h.demander).not.toHaveBeenCalled();
  });

  it("version périmée : refusée", async () => {
    expect(await demanderCorrectionAuxAgents(ID, "2026-12-10T11:00:00.000Z")).toBe("version");
    expect(h.demander).not.toHaveBeenCalled();
  });

  it("double clic : le second trouve une préparation en cours et ne pose rien de plus", async () => {
    h.demander.mockResolvedValueOnce({ ok: true, id: "chef1" });
    h.demander.mockResolvedValueOnce({ ok: false, motif: "deja_en_cours" });
    expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("ok");
    expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("deja_en_cours");
  });

  it("interrupteur éteint ou accord absent : dit tel quel", async () => {
    h.demander.mockResolvedValueOnce({ ok: false, motif: "eteint" });
    expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("eteint");
    h.demander.mockResolvedValueOnce({ ok: false, motif: "accord_v3_absent" });
    expect(await demanderCorrectionAuxAgents(ID, VERSION)).toBe("accord");
  });
});
