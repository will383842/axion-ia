import { describe, expect, it } from "vitest";
import { couvertureFaits } from "../couverture-faits";
import { extractClaims, extractClaimsComplet } from "../claims-extractor";

const phrases = (n: number) =>
  Array.from({ length: n }, (_, i) => `Le taux ${i + 1} est de ${i + 1} %.`).join(" ");

describe("couvertureFaits (L3)", () => {
  it("l'extraction complète dépasse le plafond de 30, l'extraction historique non", () => {
    expect(extractClaims(phrases(40))).toHaveLength(30);
    expect(extractClaimsComplet(phrases(40))).toHaveLength(40);
  });
  it("zéro affirmation : couvert", () => {
    expect(couvertureFaits({}, "Sans chiffre.")).toEqual({ nbAffirmations: 0, couvert: true });
  });
  it("jusqu'à 30 : couvert par le marqueur seul (anciennes preuves)", () => {
    expect(couvertureFaits({}, phrases(30)).couvert).toBe(true);
  });
  it("au-delà de 30 : couvert seulement si la vérification l'a écrit", () => {
    expect(couvertureFaits({}, phrases(31)).couvert).toBe(false);
    expect(couvertureFaits({ factCheckAffirmationsVerifiees: 30 }, phrases(31)).couvert).toBe(
      false,
    );
    expect(couvertureFaits({ factCheckAffirmationsVerifiees: "31" }, phrases(31)).couvert).toBe(
      false,
    );
    expect(couvertureFaits({ factCheckAffirmationsVerifiees: 31 }, phrases(31)).couvert).toBe(true);
  });
});
