// Recette finale S1 bis : avant le clic, le texte dit que les e-mails seront coupés, le lien d'accès à
// l'espace compris, et comment écrire à Axion-IA.com.
import { describe, expect, it } from "vitest";

import { TEXTES_ACCES_DEMANDES as T } from "../textes";

describe("demande d'effacement : ce qui est dit avant le clic", () => {
  it.each([
    ["le paragraphe", T.effacementTexte],
    ["la case à cocher", T.effacementConfirmation],
  ])("%s nomme le lien d'accès et l'adresse pour écrire", (_nom, phrase) => {
    expect(phrase).toContain("lien d'accès à");
    expect(phrase).toContain("contact@axion-ia.com");
  });
});
