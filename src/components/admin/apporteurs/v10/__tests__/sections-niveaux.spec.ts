// R3 (recette console) : les quatre écrans des niveaux sont dans « Challenges et primes », chacun
// selon le droit que sa page exige.
import { describe, expect, it } from "vitest";

import { resoudre, sectionsConsoleV10 } from "../sections";

const cles = (o: Partial<Parameters<typeof sectionsConsoleV10>[0]>) =>
  sectionsConsoleV10({ challengesActifs: true, annee: 2026, peutFacturer: false, ...o })
    .find((s) => s.cle === "challenges")!
    .pages.map((p) => p.cle);

describe("Challenges et primes : les écrans des niveaux", () => {
  it("super administrateur : les cinq", () => {
    expect(cles({ paliersActifs: true, peutFacturer: true, peutValiderPrime: true })).toEqual([
      "challenges",
      "calendrier",
      "origine",
      "budget",
      "etat",
      "reglages-challenges",
    ]);
  });
  it("administrateur : sans l'origine des ventes", () => {
    expect(cles({ paliersActifs: true, peutFacturer: true })).toEqual([
      "challenges",
      "calendrier",
      "budget",
      "etat",
      "reglages-challenges",
    ]);
  });
  it("qualité, secrétariat : état et réglages ; rédacteur, lecteur : la liste seule", () => {
    expect(cles({ paliersActifs: true })).toEqual(["challenges", "etat", "reglages-challenges"]);
    expect(cles({ paliersActifs: true, rubriqueOuverte: false })).toEqual(["challenges"]);
  });
  it("rubrique fermée, pilotage allumé : « Pilotage » garde son onglet (recette 99, N3)", () => {
    const s = sectionsConsoleV10({
      challengesActifs: true,
      pilotageActif: true,
      rubriqueOuverte: false,
      annee: 2026,
      peutFacturer: false,
    });
    expect(s.map((x) => x.cle)).toEqual(["pilotage", "challenges"]);
    expect(resoudre(s, "/apporteurs/pilotage").section.cle).toBe("pilotage");
  });
  it("« Gagnants et récompenses » : seulement si les lots sont ouverts, jamais rubrique fermée", () => {
    expect(cles({ natureActive: true })).toEqual(["challenges", "gagnants"]);
    expect(cles({ natureActive: false, paliersActifs: true })).not.toContain("gagnants");
    expect(cles({ natureActive: true, paliersActifs: true, rubriqueOuverte: false })).toEqual([
      "challenges",
    ]);
  });
  it("niveaux éteints : rien de plus", () => {
    expect(cles({ peutFacturer: true, peutValiderPrime: true })).toEqual(["challenges"]);
  });
  it("l'origine des ventes relève des challenges (fil d'Ariane)", () => {
    const s = sectionsConsoleV10({
      challengesActifs: true,
      paliersActifs: true,
      annee: 2026,
      peutFacturer: true,
      peutValiderPrime: true,
    });
    expect(resoudre(s, "/apporteurs/ventes-origine").section.cle).toBe("challenges");
  });
  it("même pour un rôle à qui elle est refusée (absente de son menu)", () => {
    const s = sectionsConsoleV10({
      challengesActifs: true,
      paliersActifs: true,
      annee: 2026,
      peutFacturer: true,
    });
    expect(resoudre(s, "/apporteurs/ventes-origine").section.cle).toBe("challenges");
  });
});
