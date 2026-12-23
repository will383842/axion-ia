// @vitest-environment node

/**
 * [DEM-1h] Écran de réussite de la sous-page : sans jour (interrupteur éteint) les phrases d'E1b
 * restent à l'identique ; avec jour, la phrase de rappel devient celle d'Axion-IA.com seule.
 */

import { describe, expect, it } from "vitest";
import { corpsReussiteEquipe } from "../reussite-client";

const base = { prenom: "Marie", informe: true, avecCoordonnees: false, rappelSouhaite: false };

describe("sans jour de rappel (interrupteur éteint) : textes d'E1b inchangés", () => {
  it("souhait + coordonnées", () => {
    expect(
      corpsReussiteEquipe("Marie", { ...base, rappelSouhaite: true, avecCoordonnees: true }),
    ).toBe("Axion-IA.com vous rappelle. Marie est informé(e) de votre souhait.");
  });
  it("souhait seul", () => {
    expect(corpsReussiteEquipe("Marie", { ...base, rappelSouhaite: true })).toBe(
      "Axion-IA.com vous rappelle.",
    );
  });
  it("informé, sans souhait", () => {
    expect(corpsReussiteEquipe("Marie", base)).toBe(
      "Axion-IA.com a bien reçu votre message et vous répond. Marie en est informé(e).",
    );
  });
  it("non informé, sans souhait", () => {
    expect(corpsReussiteEquipe("Marie", { ...base, informe: false })).toBe(
      "Axion-IA.com a bien reçu votre message et vous répond.",
    );
  });
});

describe("avec jour de rappel", () => {
  it("souhait + coordonnées : phrase d'Axion-IA.com, puis le souhait transmis", () => {
    expect(
      corpsReussiteEquipe("Marie", {
        ...base,
        rappelSouhaite: true,
        avecCoordonnees: true,
        rappelJour: "demain",
      }),
    ).toBe(
      "Axion-IA.com vous rappelle demain, entre 9 h et 19 h. Marie est informé(e) de votre souhait.",
    );
  });
  it("souhait seul", () => {
    expect(
      corpsReussiteEquipe("Marie", {
        ...base,
        rappelSouhaite: true,
        rappelJour: "lundi 14 décembre",
      }),
    ).toBe("Axion-IA.com vous rappelle lundi 14 décembre, entre 9 h et 19 h.");
  });
  it("sans souhait : le texte d'E1b ne change pas (le jour ne remplace que la phrase de rappel)", () => {
    expect(corpsReussiteEquipe("Marie", { ...base, rappelJour: "aujourd'hui" })).toBe(
      "Axion-IA.com a bien reçu votre message et vous répond. Marie en est informé(e).",
    );
  });
});

describe("T-G3 : jamais l'appel d'une personne précise promis au client", () => {
  const interdit = /vous rappelle(ra)?,? ?(par )?Marie|Marie vous rappelle|rappelé(e)? par Marie/i;
  it.each([
    { rappelSouhaite: true, avecCoordonnees: true, rappelJour: "demain" },
    { rappelSouhaite: true, avecCoordonnees: false, rappelJour: "aujourd'hui" },
    { rappelSouhaite: true, avecCoordonnees: true },
    { rappelSouhaite: false, avecCoordonnees: false },
  ])("%o", (o) => {
    expect(corpsReussiteEquipe("Marie", { ...base, ...o })).not.toMatch(interdit);
  });
});
