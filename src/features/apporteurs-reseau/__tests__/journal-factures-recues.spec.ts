/** Livre des achats avec une facture reçue (lot 4-F1). Montants INVENTÉS. */
import { describe, expect, it } from "vitest";

import { construireCsvJournal } from "../journal-autofactures-csv";
import { construireFec, ErreurFec } from "../journal-autofactures-fec";
import type { LigneJournal } from "../journal-autofactures-types";

const autofacture: LigneJournal = {
  numero: "AXI-APP-2027-0001",
  genre: "facture",
  emiseAt: new Date("2027-01-20T10:00:00Z"),
  factureRectifiee: null,
  denomination: "Entreprise A",
  siren: "000000000",
  regimeTva: "assujetti",
  numeroTva: "FR00",
  totalHtCents: 7_000,
  totalTvaCents: 1_400,
  totalTtcCents: 8_400,
  origine: "emission",
  viree: [],
};
const recue: LigneJournal = {
  ...autofacture,
  numero: "AXI-FRA-2027-0001",
  origine: "facture_recue",
  recue: { numero: "F-12", dateFacture: new Date("2027-01-10T12:00:00Z"), retiree: false },
};

describe("journal des achats", () => {
  it("FEC équilibré avec les deux origines, la date de pièce est celle de la personne", () => {
    const lignes = construireFec([autofacture, recue]).trim().split("\r\n").slice(1);
    const colonnes = lignes.map((l) => l.split("\t"));
    const somme = (i: number) =>
      colonnes.reduce((t, c) => t + Number(c[i]!.replace(",", ".")), 0).toFixed(2);
    expect(somme(11)).toBe(somme(12));
    const siennes = colonnes.filter((c) => c[8] === recue.numero);
    expect(siennes[0]![9]).toBe("20270110");
    expect(siennes[0]![3]).toBe("20270120");
    expect(siennes[0]![10]).toBe("Facture reçue F-12 Entreprise A");
    expect(colonnes[0]![1]).toBe("Achats apporteurs");
  });

  it("FEC refusé pour une facture retirée", () => {
    const retiree = { ...recue, recue: { ...recue.recue!, retiree: true } };
    expect(() => construireFec([retiree])).toThrow(ErreurFec);
    expect(() => construireFec([retiree])).toThrow(/avoir arrive dans un prochain lot/);
  });

  it("CSV : une facture retirée le dit", () => {
    const retiree = { ...recue, recue: { ...recue.recue!, retiree: true } };
    expect(construireCsvJournal([retiree])).toContain("Facture reçue (retirée, à ne pas payer)");
  });

  it("CSV : colonnes en plus seulement s'il y a une facture reçue", () => {
    expect(construireCsvJournal([autofacture])).not.toContain("N° de la personne");
    const csv = construireCsvJournal([autofacture, recue]);
    expect(csv).toContain("Origine;N° de la personne;Date de sa facture");
    expect(csv).toContain("Facture reçue;F-12;10/01/2027");
  });
});
