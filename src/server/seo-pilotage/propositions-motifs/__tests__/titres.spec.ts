/** R10 → K10 : une proposition « réécrire les titres » par gabarit en défaut (recette O4 classe B). */
import { describe, it, expect } from "vitest";
import { PLAFOND_PAR_ACTION, proposerReecrituresTitres } from "../consignes";
import { RECETTES, LIBELLES_CAUSE } from "../../diagnostic/recettes";

const g = (n: number, pages: number) => ({
  famille: "villes",
  gabarit: `/fr/gabarit-invente-${n}/[ville]`,
  modele: "Formation inventée à … | Exemple",
  pages,
  exemples: [`/fr/gabarit-invente-${n}/brissac`],
});

describe("proposerReecrituresTitres", () => {
  it("une proposition par gabarit, triée par taille, jamais une décision, preuves = recette O4", () => {
    const p = proposerReecrituresTitres(
      [g(1, 6), g(2, 40)],
      LIBELLES_CAUSE.titre_gabarit,
      RECETTES.titre_gabarit.etapes,
    );
    expect(p.map((x) => x.cible)).toEqual([
      "reecrire_titres:/fr/gabarit-invente-2/[ville]",
      "reecrire_titres:/fr/gabarit-invente-1/[ville]",
    ]);
    expect(p[0]).toMatchObject({
      action: "reecrire_titres",
      decision: false,
      priorite: 40,
      motif: LIBELLES_CAUSE.titre_gabarit,
      sources: ["/fr/gabarit-invente-2/brissac"],
    });
    expect(p[0]!.preuves[0]).toContain("40 page(s)");
    expect(p[0]!.preuves.slice(1)).toEqual([...RECETTES.titre_gabarit.etapes]);
    expect(RECETTES.titre_gabarit.classe).toBe("B");
  });
  it("aucun gabarit → rien ; plafonné", () => {
    expect(proposerReecrituresTitres([], "m", [])).toEqual([]);
    const beaucoup = Array.from({ length: PLAFOND_PAR_ACTION + 3 }, (_, i) => g(i, 5));
    expect(proposerReecrituresTitres(beaucoup, "m", [])).toHaveLength(PLAFOND_PAR_ACTION);
  });
});
