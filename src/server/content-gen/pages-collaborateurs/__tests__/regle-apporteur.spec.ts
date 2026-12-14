import { describe, expect, it } from "vitest";
import {
  avertirRoleApporteur,
  construireConsigneRedaction,
  REGLE_APPORTEUR,
  VERSION_CONSIGNE,
  VERSION_CONSIGNE_V2,
  VERSION_CONSIGNE_V3,
} from "../consigne";
import {
  construireConsigneArbitre,
  construireConsigneGeo,
  construireConsigneSeo,
} from "../examen/consignes";

const fiche = {
  genre: "collaboratrice" as const,
  ville: "Nantes",
  departementCode: "44",
  afficherVille: true,
};

describe("règle apporteur : présente et met en relation", () => {
  it("toutes les versions de la consigne de rédaction la portent", () => {
    for (const v of [VERSION_CONSIGNE, VERSION_CONSIGNE_V2, VERSION_CONSIGNE_V3]) {
      const t = construireConsigneRedaction(fiche, v);
      expect(t).toContain("met l'entreprise en relation avec l'équipe");
      expect(t).toContain("ne réalise ni la Journée IA ni aucune formation");
      expect(t).toContain("le titre, la meta, l'accroche et toutes les sections");
      expect(t).toContain("présenter, faire connaître, mettre en relation, orienter, introduire");
    }
  });
  it("les relecteurs et l'arbitre la portent aussi", () => {
    expect(construireConsigneSeo({ lieu: "à Nantes", secteurs: [] })).toContain(REGLE_APPORTEUR);
    expect(construireConsigneGeo("Camille")).toContain(REGLE_APPORTEUR);
    expect(construireConsigneArbitre()).toContain(REGLE_APPORTEUR);
  });
  it("avertissement (non bloquant) sur « j'accompagne … découverte de l'intelligence artificielle » et « je forme »", () => {
    expect(
      avertirRoleApporteur(
        "J'accompagne les entreprises de Nantes dans la découverte de l'intelligence artificielle.",
      ),
    ).toBe(true);
    expect(avertirRoleApporteur("Je forme les équipes.")).toBe(true);
    expect(
      avertirRoleApporteur("Je présente Axion-IA.com et je mets en relation avec l'équipe."),
    ).toBe(false);
  });
});
