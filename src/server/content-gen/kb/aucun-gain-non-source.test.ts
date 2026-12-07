// @vitest-environment node
/**
 * Les rédacteurs automatiques ne sont plus obligés de reprendre un gain chiffré non sourcé :
 * le contexte métier envoyé au modèle ne porte ni le bloc « bénéfice chiffré » ni le texte de
 * `benefitMeasured`. L'affichage des pages /secteurs n'est pas touché.
 */
import { describe, expect, it } from "vitest";
import { SECTOR_PAIN_MATRIX, serializePainContextForPrompt } from "./sector-pain-matrix";

describe("consigne des rédacteurs : aucun gain non sourcé", () => {
  it.each(SECTOR_PAIN_MATRIX.map((e) => [`${e.secteur}/${e.verticale}`, e] as const))(
    "%s",
    (_nom, e) => {
      const prompt = serializePainContextForPrompt(e);
      expect(prompt).not.toMatch(/bénéfice chiffré/i);
      expect(prompt).not.toContain(e.benefitMeasured);
      expect(prompt).not.toMatch(/gain chiffré|150 premiers mots|puis la preuve ou le chiffre/i);
      expect(prompt).toMatch(/aucun chiffre sans source fournie/);
      expect(prompt).toMatch(
        /ILLUSTRATIONS : ne jamais les présenter comme un gain obtenu ou promis/,
      );
      expect(prompt).toContain(e.beforeScenario);
    },
  );

  it("la matrice couvre bien 50 combinaisons", () => {
    expect(SECTOR_PAIN_MATRIX.length).toBe(50);
  });
});
