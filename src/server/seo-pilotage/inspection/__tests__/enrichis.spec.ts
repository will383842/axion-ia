import { describe, expect, it } from "vitest";

import { canoniqueDivergente, resumerEnrichis } from "../enrichis";

describe("resumerEnrichis", () => {
  it("compte les éléments, erreurs et avertissements par type", () => {
    const r = resumerEnrichis({
      detectedItems: [
        {
          richResultType: "Breadcrumbs",
          items: [{ issues: [] }, { issues: [{ severity: "WARNING" }] }],
        },
        { richResultType: "FAQ", items: [{ issues: [{ severity: "ERROR" }] }] },
      ],
    });
    expect(r).toEqual([
      { type: "Breadcrumbs", elements: 2, erreurs: 0, avertissements: 1 },
      { type: "FAQ", elements: 1, erreurs: 1, avertissements: 0 },
    ]);
  });
  it("rien de détecté : liste vide ; réponse absente : null (jamais 0 fabriqué)", () => {
    expect(resumerEnrichis({})).toEqual([]);
    expect(resumerEnrichis(undefined)).toBeNull();
  });
});

describe("canoniqueDivergente", () => {
  it("vrai seulement si les deux sont connues et différentes", () => {
    expect(canoniqueDivergente("https://axion-ia.com/fr/a", "https://axion-ia.com/fr/b")).toBe(
      true,
    );
    expect(canoniqueDivergente("https://axion-ia.com/fr/a", "https://axion-ia.com/fr/a/")).toBe(
      false,
    );
    expect(canoniqueDivergente(null, "https://axion-ia.com/fr/a")).toBe(false);
    expect(canoniqueDivergente("https://axion-ia.com/fr/a", null)).toBe(false);
  });
});
