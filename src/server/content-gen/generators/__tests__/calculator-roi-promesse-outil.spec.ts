import { describe, it, expect } from "vitest";
import { calculatorRoiConfigForTest } from "../v7-phase8-generators";
import { contientPromesseOutilFutur, retirerPromesseOutilFutur } from "../v7-phase8-shared";

describe("calculator_roi : plus de promesse d'outil inexistant", () => {
  it("la consigne ne contient plus le jargon interne et renvoie vers les vrais outils", () => {
    const focus = calculatorRoiConfigForTest.userPromptFocusSection;
    expect(focus).not.toMatch(/Session 12/i);
    expect(focus).not.toMatch(/arrive|bientôt/i);
    expect(focus).toContain("/fr/simulateur");
    expect(focus).toContain("/fr/roi");
  });

  it.each([
    "Un calculateur interactif arrive Session 12+.",
    "Le calculateur interactif arrive bientôt",
    "prévu en Session 12",
    "Cela arrive Session 13",
  ])("détecte « %s »", (txt) => {
    expect(contientPromesseOutilFutur(txt)).toBe(true);
  });

  it("ne touche pas un texte légitime qui parle d'une session de formation", () => {
    const html = "<p>La session 2 de formation dure une journée.</p>";
    expect(contientPromesseOutilFutur(html)).toBe(false);
    expect(retirerPromesseOutilFutur(html)).toBe(html);
  });

  it("ne signale pas un texte normal", () => {
    expect(contientPromesseOutilFutur("Utilisez le simulateur ROI du site.")).toBe(false);
  });

  it("retire les phrases fautives sans toucher au reste", () => {
    const out = retirerPromesseOutilFutur(
      "<p>Méthode claire.</p><p>Calculateur interactif arrive Session 12+.</p>",
    );
    expect(contientPromesseOutilFutur(out)).toBe(false);
    expect(out).toContain("Méthode claire.");
  });
});
