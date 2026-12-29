import { describe, expect, it } from "vitest";

import { palierEchu } from "../versement-alertes";
import {
  estDuVersement,
  groupesDeVersement,
  phraseDuGroupe,
  premierVersement,
  quandVerse,
} from "../versement-affiche";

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
    [
      "2.13, prime due avant le 10",
      somme("2027-01-04", "2027-02-03", true),
      "2027-02-02",
      "au plus tard le 3 février 2027",
    ],
    [
      "facturée après le 10",
      somme("2026-12-28", "2027-01-27", false),
      "2027-01-13",
      "au plus tard le 27 janvier 2027",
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

describe("à mois égal", () => {
  it("la somme due le plus tôt vient en premier, même facturée après", () => {
    const g = groupesDeVersement(
      [
        { ...somme("2027-01-20", "2027-02-19", false), htCents: 400 },
        { ...somme("2027-01-01", "2027-01-31", false), htCents: 1000 },
      ],
      le("2027-01-23"),
    );
    expect(g.map((x) => [x.htCents, x.court])).toEqual([
      [1000, "au plus tard le 31 janvier 2027"],
      [400, "début février"],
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

  it("prime dont la vérification finit après le paiement : elle le dit, à part des commissions", () => {
    const v = { ...somme("2027-07-01", "2027-08-10", true), htCents: 100 };
    const g = groupesDeVersement(
      [
        { ...v, verifiees: 1 },
        { ...v, htCents: 300 },
      ],
      le("2027-07-03"),
    );
    expect(g.map((x) => phraseDuGroupe(x, String))).toEqual([
      "Prime vérifiée en juillet : 100 HT. À verser début août.",
      "Vos clients ont fini de payer en juillet : 300 HT. À verser début août.",
    ]);
    const deux = groupesDeVersement([{ ...v, verifiees: 2 }], le("2027-07-03"));
    expect(phraseDuGroupe(deux[0]!, String)).toMatch(/^Primes vérifiées en juillet : 100 HT\./);
  });

  it("prime due un autre mois que le paiement : jamais « vos clients ont fini de payer »", () => {
    const v = { ...somme("2027-07-01", "2027-08-10", true), htCents: 100 };
    const dit = (...x: Array<{ primes: number; commissions: boolean }>) =>
      groupesDeVersement(
        x.map((dues) => ({ ...v, dues })),
        le("2027-07-03"),
      ).map((g) => phraseDuGroupe(g, String));
    const suite = " HT. À verser début août.";
    expect(dit({ primes: 1, commissions: false })).toEqual([`Prime due en juillet : 100${suite}`]);
    const seule = { primes: 1, commissions: false };
    expect(dit(seule, seule)).toEqual([`Primes dues en juillet : 200${suite}`]);
    expect(dit({ primes: 1, commissions: true })).toEqual([
      `Commissions et primes dues en juillet : 100${suite}`,
    ]);
  });
});

describe("le montant du prochain versement est celui du virement", () => {
  const janvier = somme("2027-01-05", "2027-02-10", true);
  const total = (...g: Parameters<typeof groupesDeVersement>[0]) =>
    premierVersement(groupesDeVersement(g, le("2027-01-20")));

  it("commission et prime vérifiée du même mois : une somme, deux phrases", () => {
    const pieces = [
      { ...janvier, htCents: 100_000 },
      { ...janvier, htCents: 50_000, verifiees: 1 },
      { ...somme("2027-02-02", "2027-03-10", true), htCents: 9_900 },
    ];
    expect(groupesDeVersement(pieces, le("2027-01-20"))).toHaveLength(3);
    expect(total(...pieces)).toEqual({ htCents: 150_000, quand: "début février" });
    const g = groupesDeVersement(pieces, le("2027-01-20"))[0]!;
    expect(pieces.map((p) => estDuVersement(g, p, le("2027-01-20")))).toEqual([true, true, false]);
  });

  it("deux sommes d'un même mois et une du mois suivant : seul le premier virement est annoncé", () => {
    expect(
      total(
        { ...janvier, htCents: 40_000 },
        { ...janvier, htCents: 25_050 },
        { ...somme("2027-02-02", "2027-03-10", true), htCents: 9_900 },
      ),
    ).toEqual({ htCents: 65_050, quand: "début février" });
  });

  it("commission, commission et prime dues, prime due, même moment : un seul total", () => {
    expect(
      total(
        { ...janvier, htCents: 100_000 },
        { ...janvier, htCents: 30_000, dues: { primes: 1, commissions: true } },
        { ...janvier, htCents: 20_000, dues: { primes: 1, commissions: false } },
      ),
    ).toEqual({ htCents: 150_000, quand: "début février" });
  });

  it("un montant en vérification : aucun total ; rien à verser : rien", () => {
    expect(
      total({ ...janvier, htCents: 100_000 }, { ...janvier, htCents: null, verifiees: 1 }),
    ).toEqual({ htCents: null, quand: "début février" });
    expect(total()).toBeNull();
  });
});
