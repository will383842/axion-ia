/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

// Comportement : un retrait demandé par la personne AVANT toute fiche (donc sans accord ni fiche à garder) devient un
// refus de page : sans lui, le filet quotidien créerait la page générique. Jamais un test qui lit le texte source.
const h = vi.hoisted(() => ({
  fiche: vi.fn(),
  refus: vi.fn(),
  accordRetire: vi.fn(),
  brouillon: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: h.fiche } } }));
vi.mock("@/lib/equipe/revalider-distant", () => ({ revaliderFicheDepuisLeWorker: vi.fn() }));
vi.mock("@/lib/equipe/signaler-retrait", () => ({ signalerRetraitAuxMoteurs: vi.fn() }));
vi.mock("@/server/equipe/photo-variantes", () => ({
  jetonDeUrl: vi.fn(),
  purgerVariantesDuJeton: vi.fn(),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../page-provisoire-accord", () => ({ retirerAccordProvisoire: h.accordRetire }));
vi.mock("../page-equipe-brouillon-vidage", () => ({ viderBrouillon: h.brouillon }));
vi.mock("../page-equipe-refus", () => ({ enregistrerRefus: h.refus }));

import { retirerPageEquipeDeLApporteur } from "../page-equipe-retrait";

const ID = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  vi.clearAllMocks();
  h.fiche.mockResolvedValue(null);
  h.refus.mockResolvedValue(undefined);
  h.accordRetire.mockResolvedValue(undefined);
  h.brouillon.mockResolvedValue(undefined);
});

describe("page-equipe-retrait : retrait sans fiche", () => {
  it("la personne retire sans fiche : un refus de page est enregistré, aucune fiche trouvée", async () => {
    const r = await retirerPageEquipeDeLApporteur(ID, "personne");
    expect(r).toEqual({ etat: "aucune_fiche" });
    expect(h.refus).toHaveBeenCalledWith(ID, "espace");
  });

  it.each(["retrait_reseau", "demission", "blocage"] as const)(
    "retrait décidé par la console (%s) sans fiche : aucun refus de la personne n'est inventé",
    async (motif) => {
      expect(await retirerPageEquipeDeLApporteur(ID, motif)).toEqual({ etat: "aucune_fiche" });
      expect(h.refus).not.toHaveBeenCalled();
    },
  );

  it("un échec d'enregistrement du refus ne fait jamais lever le retrait", async () => {
    h.refus.mockRejectedValue(new Error("base"));
    await expect(retirerPageEquipeDeLApporteur(ID, "personne")).resolves.toEqual({
      etat: "aucune_fiche",
    });
  });
});
