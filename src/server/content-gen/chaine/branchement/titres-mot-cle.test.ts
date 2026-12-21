import { describe, expect, it } from "vitest";
import { PLAN_COMPLET } from "../../plan-365/plan-complet";
import { motsSignificatifs } from "../roles/structure-hn";

/**
 * Test de données de la chaîne : le titre d'un sujet du plan (365 + 200) porte au moins un mot
 * significatif de son motCle, sinon le H1 du brief sortirait sans mot-clé (`h1_sans_mot_cle`).
 * Même fonction que le stratège (`motsSignificatifs`), importée, jamais recopiée.
 */
describe("plan complet (365 + 200) : titre et motCle partagent un mot significatif", () => {
  // Exceptions explicites : aucune (le titre est figé par l'empreinte id;titre, le motCle se corrige).
  const EXCEPTIONS = new Set<string>([]);

  it("chaque titre porte un mot significatif de son motCle", () => {
    expect(PLAN_COMPLET).toHaveLength(365 + 200);
    const fautifs = PLAN_COMPLET.filter((s) => {
      if (EXCEPTIONS.has(s.id)) return false;
      const cle = new Set(motsSignificatifs(s.motCle));
      return !motsSignificatifs(s.question).some((m) => cle.has(m));
    }).map((s) => `${s.id} « ${s.question} » / « ${s.motCle} »`);
    expect(fautifs).toEqual([]);
  });
});
