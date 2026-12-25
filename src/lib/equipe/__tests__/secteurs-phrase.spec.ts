import { describe, expect, it } from "vitest";
import { SECTEURS_CHOIX_V2 } from "../donnees/questionnaires";
import { premierSecteurEnPhrase, secteurDansPhrase } from "../secteurs-phrase";

describe("secteurDansPhrase", () => {
  it("chaque secteur de la liste (sauf Autre) a une forme avec article, sans « : » ni parenthèse", () => {
    for (const nom of SECTEURS_CHOIX_V2) {
      const f = secteurDansPhrase(nom);
      if (nom === "Autre") {
        expect(f).toBeNull();
        continue;
      }
      expect(f, nom).not.toBeNull();
      expect(f!, nom).toMatch(/^(le |la |les |l')/);
      expect(f!, nom).not.toMatch(/[:(]/);
    }
  });
  it("un nom libre ou inconnu ne devient jamais une phrase", () => {
    expect(secteurDansPhrase("Fabrication de bougies")).toBeNull();
    expect(secteurDansPhrase("")).toBeNull();
    expect(secteurDansPhrase("constructor")).toBeNull();
  });
  it("le premier secteur qui a une forme est pris", () => {
    expect(
      premierSecteurEnPhrase([{ nom: "Autre" }, { nom: "Droit : avocats, notaires, huissiers" }]),
    ).toBe("le droit");
    expect(premierSecteurEnPhrase([{ nom: "Autre" }])).toBeNull();
    expect(premierSecteurEnPhrase([])).toBeNull();
  });
});
