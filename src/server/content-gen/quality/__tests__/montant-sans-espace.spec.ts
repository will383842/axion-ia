import { describe, expect, it } from "vitest";
import { findNonSsotPrices } from "../price-gate";

const valeurs = (texte: string) => findNonSsotPrices(texte).map((v) => v.value);

describe("montant écrit sans séparateur de milliers", () => {
  it.each([
    ["Notre audit coûte 3500 €.", 3500],
    ["Pour 3500€, nous vous faisons gagner dix heures.", 3500],
    ["Notre forfait est à 12000 euros.", 12000],
    ["En 2026 3500 € suffisent.", 3500],
    ["Comptez 3500,00 € HT.", 3500],
    ["Notre audit coûte 3 500 €.", 3500],
    ["Notre audit coûte 3.500 €.", 3500],
    ["Notre audit coûte 3\u202f500 €.", 3500],
  ])("hors grille, vu : %s", (texte, valeur) => {
    expect(valeurs(texte)).toEqual([valeur]);
  });

  it.each([
    "La journée est à 1490 € HT.",
    "La journée est à 1490€ HT.",
    "La journée est à 1490,00 € HT.",
    "La journée est à 1 490,00 € HT.",
    "En 2026, 3500 entreprises ont répondu.",
    "Un serveur à 3500 $ par an.",
  ])("prix officiel, ou pas un montant en euros : %s", (texte) => {
    expect(valeurs(texte)).toEqual([]);
  });

  it("une amende légale sans séparateur reste tolérée sur demande", () => {
    const texte = "Une amende de 35000000 € ou 7 % du chiffre d'affaires.";
    expect(findNonSsotPrices(texte, { sanctionsLegalesTolerees: true })).toEqual([]);
    expect(valeurs(texte)).toEqual([35000000]);
  });
});
