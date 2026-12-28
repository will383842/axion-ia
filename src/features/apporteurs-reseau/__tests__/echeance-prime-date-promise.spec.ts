// La date de virement promise, lue dans le texte figé d'un règlement. Règlements et dates d'essai.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { datePromise } from "../echeance-prime";

const preuve = (payeeIntegralementLe: string | null, journees = 1) => ({
  payeeIntegralementLe,
  journees,
});
const jour = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const PREUVES = [preuve("2027-02-10"), preuve("2027-01-20"), preuve("2027-03-01")];

describe("date promise par le règlement", () => {
  it("compte à partir de la Journée qui atteint le seuil, dans l'ordre des factures", () => {
    const r = "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.";
    expect(jour(datePromise(r, PREUVES, 2))).toBe("2027-02-19");
  });

  it("sans ordre écrit, retient la plus proche : Journée payée ou Journée facturée", () => {
    const r = "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.";
    // La deuxième facturée est payée le 10/02 ; deux Journées étaient déjà payées le 20/01.
    const tardive = [preuve("2027-01-05"), preuve("2027-02-10"), preuve("2027-01-20")];
    expect(jour(datePromise(r, tardive, 2))).toBe("2027-02-19");
  });

  it("factures du même jour : la même date, quel que soit l'ordre des preuves", () => {
    const r = "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.";
    const f = (numero: string, paye: string) => ({
      ...preuve(paye),
      numero,
      jourFacture: "2027-01-04",
    });
    // Par numéro : 9 (payée le 10/02), 10 (payée le 20/01), 11 (payée le 05/01).
    const [a, b, c] = [f("F-9", "2027-02-10"), f("F-10", "2027-01-20"), f("F-11", "2027-01-05")];
    const ordres = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ];
    // Deuxième payée : 20/01. Deuxième facturée : F-10, payée le 20/01 aussi.
    expect(new Set(ordres.map((o) => jour(datePromise(r, o, 2))))).toEqual(new Set(["2027-02-19"]));
    // Troisième payée : 10/02 (12/03). Troisième facturée : F-11, payée le 05/01 (04/02) : la plus proche.
    expect(new Set(ordres.map((o) => jour(datePromise(r, o, 3))))).toEqual(new Set(["2027-02-04"]));
  });

  it("suit l'ordre des paiements quand le règlement le dit", () => {
    const r =
      "Il est versé au plus tard 35 jours après le paiement en entier de la Journée qui le fait atteindre, ou 65 jours après la remise du dernier rapport. Les Journées se comptent dans l’ordre où elles sont payées en entier.";
    expect(jour(datePromise(r, PREUVES, 2))).toBe("2027-03-17");
  });

  it("compte les Journées d'une même commande", () => {
    const r = "au plus tard 10 jours après le paiement en entier de la deuxième Journée";
    expect(jour(datePromise(r, [preuve("2027-01-01", 3)], 2))).toBe("2027-01-11");
  });

  it("lit une date fixe", () => {
    const r = "Chaque niveau atteint est versé au plus tard le 1er décembre 2027, ou plus tard.";
    expect(jour(datePromise(r, [], 2))).toBe("2027-12-01");
  });

  it("ne confond pas la date limite de paiement du client avec la date de versement", () => {
    const r = "Seules comptent les Journées payées par leur client au plus tard le 31 mars 2027.";
    expect(datePromise(r, PREUVES, 2)).toBeNull();
  });

  it("rend null sans délai lisible, sous le seuil ou sans date de paiement", () => {
    const r = "au plus tard 30 jours après le paiement intégral de la deuxième Journée";
    expect(datePromise("Règlement d'essai.", PREUVES, 2)).toBeNull();
    expect(datePromise(r, PREUVES, 4)).toBeNull();
    expect(datePromise(r, [preuve("2027-01-01"), preuve(null)], 2)).toBeNull();
  });
});
