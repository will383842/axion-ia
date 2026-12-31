import { describe, expect, it } from "vitest";
import { SYSTEM_COLLECTEUR } from "./collecteur-faits";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";
import { SYSTEM_STRATEG, horsSujet } from "./strateg-brief";
import { sujetIndustriel } from "./sujet-industriel";

describe("train 11 lot 3 : FAQ et faits réservés", () => {
  const atelier = ["Devis en sous-traitance mécanique"];
  const question = "Qui peut consulter les plans confidentiels ?";

  it("la confidentialité des plans reste dans un sujet industriel, pas ailleurs", () => {
    expect(sujetIndustriel(atelier)).toBe(true);
    expect(horsSujet(question, atelier)).toBe(false);
    expect(sujetIndustriel(["Relances de factures d'une association"])).toBe(false);
    expect(horsSujet(question, ["Relances de factures d'une association"])).toBe(true);
  });

  it("consignes au rédacteur et au collecteur", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("renvoyer vers un organisme n'est pas gardée");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("« qui fait quoi »");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("40 à 60 mots (vise 50)");
    expect(SYSTEM_COLLECTEUR).toContain("Chiffre local demandé");
    expect(SYSTEM_STRATEG).toContain("la confidentialité des plans et des données");
  });
});
