/** Lecture de la proposition de déduction : garde admin, interrupteur éteint, lecture seule. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  garde: vi.fn(),
  active: vi.fn(),
  journees: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({ requireAdminWrite: h.garde }));
vi.mock("@/server/qualiopi/devis/deduction-journee-ia/branchement", () => ({
  deductionActivePourClient: h.active,
  jourDeParis: () => "2026-12-09",
}));
vi.mock("@/server/qualiopi/devis/deduction-journee-ia/sources", () => ({
  journeesDuClient: h.journees,
}));

import { VUE_INACTIVE } from "@/server/qualiopi/devis/deduction-journee-ia/vue";
import { lireDeductionJourneeIaAction } from "./devis-deduction";

const CLIENT = "22222222-2222-4222-8222-222222222222";
const entree = {
  clientId: CLIENT,
  activite: "implementation" as const,
  journeeIa: false,
  lignes: [{ designation: "Mise en service", quantite: 1, prixUnitaireHtCents: 600_000 }],
};

beforeEach(() => {
  h.garde.mockReset().mockResolvedValue({ userId: "u1" });
  h.active.mockReset().mockResolvedValue(true);
  h.journees.mockReset().mockResolvedValue([]);
});

describe("lireDeductionJourneeIaAction", () => {
  it("la garde d'écriture admin passe en premier : un refus de la garde remonte, aucune lecture", async () => {
    h.garde.mockRejectedValue(new Error("non autorisé"));
    await expect(lireDeductionJourneeIaAction(entree)).rejects.toThrow("non autorisé");
    expect(h.active).not.toHaveBeenCalled();
    expect(h.journees).not.toHaveBeenCalled();
  });
  it("interrupteur éteint : VUE_INACTIVE, aucune lecture de journée", async () => {
    h.active.mockResolvedValue(false);
    expect(await lireDeductionJourneeIaAction(entree)).toEqual({ data: VUE_INACTIVE });
    expect(h.journees).not.toHaveBeenCalled();
  });
  it("données invalides : refusées (quantité nulle, négative ou infinie)", async () => {
    for (const quantite of [0, -1, Number.POSITIVE_INFINITY, Number.NaN]) {
      const r = await lireDeductionJourneeIaAction({
        ...entree,
        lignes: [{ designation: "x", quantite, prixUnitaireHtCents: 100 }],
      });
      expect(r).toEqual({ error: "Données invalides" });
    }
  });
  it("interrupteur allumé, aucune journée : proposition « aucune journée »", async () => {
    const r = await lireDeductionJourneeIaAction(entree);
    expect(r).toMatchObject({
      data: { actif: true, proposition: { applicable: false, raison: "aucune_journee" } },
    });
  });
  it("la date saisie est transmise à la vue (journée sans date)", async () => {
    h.journees.mockResolvedValue([
      {
        journeeDevisId: "j1",
        numero: "AXI-DEV-2026-041",
        dateJournee: null,
        origineDate: null,
        realisee: true,
        prixHtCents: 149_000,
        remboursee: false,
        dejaDeduite: null,
      },
    ]);
    const sans = await lireDeductionJourneeIaAction(entree);
    expect(sans).toMatchObject({
      data: { proposition: { raison: "date_inconnue", dateRequise: true, forcage: null } },
    });
    const avec = await lireDeductionJourneeIaAction({ ...entree, dateJourneeSaisie: "2026-11-14" });
    expect(avec).toMatchObject({
      data: { proposition: { forcage: { dateJournee: "2026-11-14" } } },
    });
  });
});
