// « Ma page sur le site » depuis l'espace : proposable seulement interrupteur allumé, sans accord actif, sans fiche liée.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: vi.fn(),
  accord: vi.fn(),
  fiche: vi.fn(),
  exclusion: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findUnique: h.fiche },
    apporteurPageProvisoireAccord: { findUnique: h.accord },
  },
}));
vi.mock("../page-equipe-eligibilite", () => ({ exclusionsCommunesPage: h.exclusion }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accordProvisoireSignature: "equipe.accord_provisoire_signature" },
  interrupteurEquipeActif: h.actif,
}));

import { surLeSiteProposable } from "../page-provisoire-espace";

beforeEach(() => {
  vi.clearAllMocks();
  h.actif.mockResolvedValue(true);
  h.accord.mockResolvedValue(null);
  h.fiche.mockResolvedValue(null);
  h.exclusion.mockResolvedValue(null);
});

describe("surLeSiteProposable", () => {
  it("allumé, ni accord ni fiche : oui", async () => {
    expect(await surLeSiteProposable("A1")).toBe(true);
    expect(h.actif).toHaveBeenCalledWith("equipe.accord_provisoire_signature");
  });

  it("accord déjà retiré, aucune fiche : oui (la personne peut redonner son accord)", async () => {
    h.accord.mockResolvedValue({ retireAt: new Date() });
    expect(await surLeSiteProposable("A1")).toBe(true);
  });

  it("interrupteur éteint : non, sans rien lire", async () => {
    h.actif.mockResolvedValue(false);
    expect(await surLeSiteProposable("A1")).toBe(false);
    expect(h.accord).not.toHaveBeenCalled();
  });

  it("accord actif : non", async () => {
    h.accord.mockResolvedValue({ retireAt: null });
    expect(await surLeSiteProposable("A1")).toBe(false);
  });

  it("fiche déjà liée au dossier : non", async () => {
    h.fiche.mockResolvedValue({ id: "m1" });
    expect(await surLeSiteProposable("A1")).toBe(false);
  });

  it("préavis ouvert, dossier résilié, effacé ou retiré : non (la page ne serait jamais créée)", async () => {
    for (const motif of ["preavis", "non_signe", "retire"]) {
      h.exclusion.mockResolvedValueOnce(motif);
      expect(await surLeSiteProposable("A1")).toBe(false);
    }
    expect(h.exclusion).toHaveBeenCalledWith("A1");
  });

  it("refus de page (B2e) : ne bloque pas, comme à la création", async () => {
    h.exclusion.mockResolvedValue("refus");
    expect(await surLeSiteProposable("A1")).toBe(true);
  });

  it("panne de lecture : non", async () => {
    h.accord.mockRejectedValue(new Error("base"));
    expect(await surLeSiteProposable("A1")).toBe(false);
  });
});
