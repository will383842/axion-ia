import { describe, expect, it } from "vitest";

import { communes, phrases, ressemblance, suites, textePropre } from "../ressemblance";

describe("suites de 3 mots", () => {
  const a = suites(["Le client paie toute sa facture."]);

  it("identiques : 100 % de ressemblance, 0 % de texte propre", () => {
    expect(ressemblance(a, a)).toBe(1);
    expect(textePropre(a, [a])).toBe(0);
  });

  it("sans rapport : l'inverse", () => {
    const b = suites(["Une journée dans vos locaux, à prix fixe."]);
    expect(ressemblance(a, b)).toBe(0);
    expect(textePropre(a, [b])).toBe(1);
  });

  it("une suite ne passe pas d'un bloc à l'autre", () => {
    expect(suites(["un deux trois quatre"], 5).size).toBe(0);
    expect(suites(["un deux trois quatre cinq six"], 5).size).toBe(2);
    expect(suites(["un deux", "trois"]).size).toBe(0);
  });

  it("phrases communes, casse et ponctuation ignorées", () => {
    expect(
      communes(
        phrases(["Le client paie toute sa facture."]),
        phrases(["le client PAIE toute sa facture"]),
      ),
    ).toHaveLength(1);
  });
});
