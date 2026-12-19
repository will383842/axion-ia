import { describe, expect, it } from "vitest";
import {
  budgetPassage,
  comparerParUtilite,
  estUtileDirigeant,
  scoreUtiliteDirigeant,
} from "../utilite-dirigeant";
import { plafondActualitesSemaineEffectif } from "../../quality/relecture-obligatoire";

describe("scoreUtiliteDirigeant", () => {
  it.each([
    ["Facture électronique : une obligation pour toutes les PME"],
    ["E-invoicing mandatory for small businesses: new compliance deadline"],
    ["Subvention France Num : 500 € d'aide publique pour votre TPE"],
    ["Microsoft 365 Copilot : le prix baisse pour les PME"],
    ["Automatiser vos devis et votre facturation pour gagner du temps"],
    ["IA : la gestion des stocks automatisée pour les commerçants"],
    ["Cybersécurité : data leaks hit small businesses using ChatGPT"],
    ["ChatGPT arrive dans Excel"],
  ])("utile : %s", (titre) => {
    expect(estUtileDirigeant(scoreUtiliteDirigeant(titre))).toBe(true);
  });

  it.each([
    ["Une start-up IA lève 200 millions de dollars en levée de fonds"],
    ["Startup raises $50M Series B at $1B valuation"],
    ["Researchers publish a new arXiv preprint on transformer benchmarks"],
    ["Nvidia unveils a new GPU chip for data centers"],
    ["Wall Street : les actions en bourse de l'IA chutent au Nasdaq"],
    ["Rumeur : OpenAI préparerait un nouveau modèle, selon des fuites"],
    ["OpenAI is reportedly planning a leaked device, rumors say"],
    ["US sanctions target Chinese AI labs"],
    ["Trump signs executive order blocking state AI regulation"],
    ["Google DeepMind workers sign letter before deadline"],
    ["Les marchés des obligations inquiets de l'IA"],
  ])("bruit : %s", (titre) => {
    expect(estUtileDirigeant(scoreUtiliteDirigeant(titre))).toBe(false);
  });

  it("le bruit retire des points à un sujet utile", () => {
    const utile = scoreUtiliteDirigeant("Facture électronique : obligation pour les PME");
    const bruit = scoreUtiliteDirigeant(
      "Facture électronique : obligation pour les PME, la start-up lève 30 millions en levée de fonds",
    );
    expect(bruit).toBeLessThan(utile);
  });

  it("entrée vide ou nulle = 0", () => {
    expect(scoreUtiliteDirigeant("", "")).toBe(0);
    expect(scoreUtiliteDirigeant(null, undefined)).toBe(0);
  });
});

describe("comparerParUtilite", () => {
  it("score d'abord, puis date", () => {
    const l = [
      { n: "recent-faible", score: 3, ts: 300 },
      { n: "ancien-fort", score: 5, ts: 100 },
      { n: "recent-fort", score: 5, ts: 200 },
      { n: "sans-date", score: 3, ts: null },
    ].sort(comparerParUtilite);
    expect(l.map((x) => x.n)).toEqual(["recent-fort", "ancien-fort", "recent-faible", "sans-date"]);
  });
});

describe("budgetPassage", () => {
  const base = { maxParJour: 5, maxParSemaine: 2, dejaAujourdhui: 0, dejaSurSeptJours: 0 };
  it("au plus 1 par jour", () => expect(budgetPassage(base)).toBe(1));
  it("2 sur 7 jours → 0", () => expect(budgetPassage({ ...base, dejaSurSeptJours: 2 })).toBe(0));
  it("1 aujourd'hui → 0", () =>
    expect(budgetPassage({ ...base, dejaAujourdhui: 1, dejaSurSeptJours: 1 })).toBe(0));
  it("pause jour", () => expect(budgetPassage({ ...base, maxParJour: 0 })).toBe(0));
  it("pause semaine", () => expect(budgetPassage({ ...base, maxParSemaine: 0 })).toBe(0));
});

describe("plafondActualitesSemaineEffectif", () => {
  it("défaut 2, bornes 0 à 7, entier", () => {
    expect(plafondActualitesSemaineEffectif(undefined)).toBe(2);
    expect(plafondActualitesSemaineEffectif("x")).toBe(2);
    expect(plafondActualitesSemaineEffectif(0)).toBe(0);
    expect(plafondActualitesSemaineEffectif(3.9)).toBe(3);
    expect(plafondActualitesSemaineEffectif(50)).toBe(7);
    expect(plafondActualitesSemaineEffectif(-4)).toBe(0);
  });
  it("bornes : 0 accepté, 7 accepté, 8 refusé (ramené à 7)", () => {
    expect(plafondActualitesSemaineEffectif(0)).toBe(0);
    expect(plafondActualitesSemaineEffectif(7)).toBe(7);
    expect(plafondActualitesSemaineEffectif(8)).toBe(7);
    expect(plafondActualitesSemaineEffectif(8)).not.toBe(8);
  });
});
