import { describe, it, expect } from "vitest";
import { evaluateBenefitConcreteness, ANTI_FLUFF_PHRASES } from "../benefit-concreteness-gate";

describe("benefit-concreteness-gate (PH2)", () => {
  it("texte commercial fort (avant/après + 0 fluff) → score 100", () => {
    const content =
      "Cet audit vous apporte 30% de gain sur la saisie et 60% de réduction des erreurs. " +
      "Avant : vos équipes ressaisissent tout. Désormais : la donnée circule seule.";
    const r = evaluateBenefitConcreteness(content);
    expect(r.concreteNumbersCount).toBeGreaterThanOrEqual(2);
    expect(r.hasBeforeAfter).toBe(true);
    expect(r.antiFluffFound).toEqual([]);
    expect(r.score).toBe(100);
    expect(r.feedback).toBe("");
  });

  it("texte vide ou jargon creux → score bas + feedback ciblé (jamais de throw)", () => {
    const content =
      "Notre solution IA innovante révolutionne votre activité grâce à des synergies puissantes.";
    const r = evaluateBenefitConcreteness(content);
    expect(r.score).toBeLessThan(70);
    expect(r.antiFluffFound.length).toBeGreaterThan(0);
    expect(r.antiFluffFound).toContain("solution ia");
    expect(r.feedback).toMatch(/jargon|scénario/i);
  });

  it("chiffres seuls (sans avant/après, sans fluff) → 30 : un chiffre ne rapporte aucun point", () => {
    const content = "Vous récupérez 30% de gain et 2 h par semaine sur les relances.";
    const r = evaluateBenefitConcreteness(content);
    expect(r.concreteNumbersCount).toBeGreaterThanOrEqual(2);
    expect(r.hasBeforeAfter).toBe(false);
    expect(r.score).toBe(30);
  });

  it("même texte avec ou sans chiffre → même score ; le feedback ne demande jamais de chiffre", () => {
    const sans = "Avant : saisie à la main. Désormais : la donnée circule seule.";
    const avec = `${sans} Vous gagnez 30% de gain.`;
    expect(evaluateBenefitConcreteness(avec).score).toBe(evaluateBenefitConcreteness(sans).score);
    const manque = evaluateBenefitConcreteness("Rien de précis ici.");
    expect(manque.feedback).not.toMatch(/ajoute des données chiffrées/i);
  });

  it("détecte le scénario avant/après", () => {
    const before = evaluateBenefitConcreteness("Avant : c'était long.");
    expect(before.hasBeforeAfter).toBe(false); // après manquant
    const both = evaluateBenefitConcreteness("Avant : c'était long. Désormais : tout est rapide.");
    expect(both.hasBeforeAfter).toBe(true);
  });

  it("string vide / null → score 0, pas d'exception", () => {
    expect(evaluateBenefitConcreteness("").score).toBe(0);
    // @ts-expect-error robustesse runtime
    expect(evaluateBenefitConcreteness(null).score).toBe(0);
  });

  it("est déterministe (même entrée → même score)", () => {
    const c = "30% de gain. 60% de réduction. Avant : X. Désormais : Y.";
    expect(evaluateBenefitConcreteness(c).score).toBe(evaluateBenefitConcreteness(c).score);
  });

  it("la liste anti-fluff est distincte et non vide (concept marketing creux)", () => {
    expect(ANTI_FLUFF_PHRASES.length).toBeGreaterThan(10);
    expect(ANTI_FLUFF_PHRASES).toContain("synergies");
    expect(ANTI_FLUFF_PHRASES).toContain("disruptif");
  });
});
