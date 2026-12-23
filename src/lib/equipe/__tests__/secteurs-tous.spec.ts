import { describe, expect, it, vi } from "vitest";
import { SECTEURS_CHOIX_V2 } from "@/lib/equipe/donnees/questionnaires";
import {
  lienDuSecteur,
  secteursManquants,
  secteursSupplementaires,
} from "@/lib/equipe/secteurs-liens";
import { FICHE_GAELLE, secteursGaelleTous } from "../../../../scripts/equipe/secteurs-gaelle-tous";

const QUATRE = [
  "Bâtiment et travaux publics",
  "Immobilier et agences",
  "Tourisme et loisirs",
  "Droit : avocats, notaires, huissiers",
];

describe("secteurs au-delà de 5", () => {
  it("liste tous les secteurs sans ligne détaillée, dans l'ordre du catalogue", () => {
    const choix = SECTEURS_CHOIX_V2.filter((s) => s !== "Autre").join(" ; ");
    const sup = secteursSupplementaires(choix, undefined, QUATRE);
    expect(sup).toHaveLength(SECTEURS_CHOIX_V2.length - 1 - QUATRE.length);
    expect(sup).not.toContain(QUATRE[0]);
  });
  it("une fiche à 4 secteurs n'a aucun supplément", () => {
    expect(secteursSupplementaires(QUATRE.join(" ; "), undefined, QUATRE)).toEqual([]);
  });
  it("lien interne seulement si une page secteur existe", () => {
    expect(lienDuSecteur("Bâtiment et travaux publics")).toBe("/secteurs/btp_immobilier");
    expect(lienDuSecteur("Agroalimentaire")).toBeUndefined();
  });
});

describe("script secteurs-gaelle-tous", () => {
  const faux = () => {
    const update = vi.fn();
    const findUnique = vi.fn().mockResolvedValue({
      categoryAnswers: { categorie: { secteurs_choix: QUATRE.join(" ; "), zone: "x" } },
    });
    return { update, client: { teamMember: { findUnique, update } } };
  };
  it("essai à blanc : affiche, n'écrit rien", async () => {
    const { update, client } = faux();
    const journal = vi.fn();
    const r = await secteursGaelleTous(client, false, journal);
    expect(update).not.toHaveBeenCalled();
    expect(r.ajoutes.length).toBe(SECTEURS_CHOIX_V2.length - 1 - QUATRE.length);
    expect(journal).toHaveBeenCalled();
  });
  it("--appliquer : ajoute sans toucher aux autres champs ; idempotent", async () => {
    const { update, client } = faux();
    await secteursGaelleTous(client, true, () => {});
    const arg = update.mock.calls[0]![0] as {
      where: { id: string };
      data: { categoryAnswers: { categorie: Record<string, string> } };
    };
    expect(arg.where.id).toBe(FICHE_GAELLE);
    expect(arg.data.categoryAnswers.categorie["zone"]).toBe("x");
    const ecrit = arg.data.categoryAnswers.categorie["secteurs_choix"]!;
    expect(secteursManquants(ecrit)).toEqual([]);
    expect(ecrit.split(" ; ")).toHaveLength(SECTEURS_CHOIX_V2.length - 1);
    const client2 = {
      teamMember: {
        findUnique: vi.fn().mockResolvedValue({ categoryAnswers: arg.data.categoryAnswers }),
        update: vi.fn(),
      },
    };
    const r2 = await secteursGaelleTous(client2, true, () => {});
    expect(r2.ecrit).toBe(false);
    expect(client2.teamMember.update).not.toHaveBeenCalled();
  });
});
