import { describe, expect, it } from "vitest";

import { palierEchu } from "../versement-alertes";
import { groupesDeVersement, quandVerse } from "../versement-affiche";

const le = (j: string) => new Date(`${j}T10:00:00Z`);
const somme = (paye: string, echeance: string, auDix: boolean) => ({
  paiement: le(paye),
  echeance: le(echeance),
  auDix,
});

describe("quand l'apporteur lit que c'est versé", () => {
  it.each([
    ["mois en cours", somme("2027-02-03", "2027-03-10", true), "2027-02-05", "début mars"],
    [
      "contrat au 10",
      somme("2027-01-20", "2027-02-10", true),
      "2027-02-02",
      "au plus tard le 10 février",
    ],
    ["contrat à 30 jours", somme("2027-01-20", "2027-02-19", false), "2027-02-02", "début février"],
    ["après le 10", somme("2027-01-20", "2027-02-10", true), "2027-02-11", "à venir"],
    ["mois plus ancien", somme("2027-01-20", "2027-02-19", false), "2027-04-02", "à venir"],
    [
      "prime due avant le versement",
      somme("2027-01-01", "2027-01-31", false),
      "2027-01-05",
      "au plus tard le 31 janvier 2027",
    ],
    ["date de prime passée", somme("2027-01-01", "2027-01-31", false), "2027-02-02", "à venir"],
  ])("%s", (_nom, s, jour, attendu) => {
    expect(quandVerse(s, le(jour)).court).toBe(attendu);
  });

  it("un groupe par mois ; un montant en vérification n'est jamais additionné", () => {
    const g = groupesDeVersement(
      [
        { ...somme("2027-02-02", "2027-03-10", true), htCents: 300 },
        { ...somme("2027-01-10", "2027-02-10", true), htCents: 100 },
        { ...somme("2027-01-12", "2027-02-10", true), htCents: null },
      ],
      le("2027-02-03"),
    );
    expect(g.map((x) => [x.mois, x.htCents])).toEqual([
      ["2027-01", null],
      ["2027-02", 300],
    ]);
  });
});

describe("palier d'alerte du versement de mars 2027", () => {
  it.each([
    ["2027-03-31", null],
    ["2027-04-01", "pret"],
    ["2027-04-07", "pret"],
    ["2027-04-08", "reste"],
    ["2027-04-09", "dernier"],
    ["2027-04-10", "dernier"],
    ["2027-04-11", null],
  ])("%s → %s", (jour, attendu) => {
    expect(palierEchu("2027-03", le(jour))).toBe(attendu);
  });
});
