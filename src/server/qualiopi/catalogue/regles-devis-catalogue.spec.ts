import { describe, expect, it } from "vitest";

import type { OptionDevisV1 } from "./fiche-produit";
import { contientFormation, montantRetenuDevis } from "./regles-devis-catalogue";

const photo = (nature: string, composants: { nature: string }[] = []) =>
  ({
    code: "AXI-PRD-001",
    version: 1,
    nom: "P",
    nature,
    avantages: [],
    livrables: [],
    etapesApresSignature: [],
    composants: composants.map((c) => ({ libelle: "c", montantHtCents: 1, ...c })),
  }) as never;

describe("contientFormation", () => {
  it("activité formation", () => {
    expect(contientFormation([], "formation")).toBe(true);
  });
  it("ligne de nature formation ou journée", () => {
    expect(contientFormation([{ nature: "formation" }], "audit")).toBe(true);
    expect(contientFormation([{ nature: "journee" }], null)).toBe(true);
  });
  it("produit ou composant de nature formation", () => {
    expect(contientFormation([{ produit: photo("formation") }], "audit")).toBe(true);
    expect(
      contientFormation([{ produit: photo("audit", [{ nature: "formation" }]) }], "audit"),
    ).toBe(true);
  });
  it("ligne libre sans nature : faux", () => {
    expect(contientFormation([{ designation: "Prestation" }], "audit")).toBe(false);
    expect(contientFormation([], undefined)).toBe(false);
  });
  it("autres natures : faux", () => {
    expect(contientFormation([{ nature: "audit" }, { produit: photo("conseil") }], "audit")).toBe(
      false,
    );
  });
});

const opt = (over: Partial<OptionDevisV1>): OptionDevisV1 => ({
  code: "o",
  libelle: "O",
  benefice: "B",
  deltaHtCents: 0,
  unite: "forfait",
  quantiteMax: 1,
  cocheParDefaut: false,
  ...over,
});

describe("montantRetenuDevis", () => {
  it("ancien devis sans options : montant inchangé", () => {
    expect(montantRetenuDevis({ montantTotalHtCents: 123_456 })).toBe(123_456);
    expect(montantRetenuDevis({ montantTotalHtCents: 123_456, options: null, offre: null })).toBe(
      123_456,
    );
    expect(montantRetenuDevis({ montantTotalHtCents: 0, options: [] })).toBe(0);
  });
  it("sans choix : ajoute les options cochées par défaut × 1", () => {
    const options = [
      opt({ code: "a", deltaHtCents: 5000, cocheParDefaut: true, quantiteMax: 4 }),
      opt({ code: "b", deltaHtCents: -2000, cocheParDefaut: true }),
      opt({ code: "c", deltaHtCents: 99_000 }),
    ];
    expect(montantRetenuDevis({ montantTotalHtCents: 100_000, options })).toBe(103_000);
  });
  it("avec choix d'options : delta × quantité choisie", () => {
    const options = [
      opt({ code: "a", deltaHtCents: 5000, cocheParDefaut: true, quantiteMax: 4 }),
      opt({ code: "c", deltaHtCents: -1000, quantiteMax: 2 }),
    ];
    const choixRetenu = {
      options: [
        { code: "a", quantite: 3 },
        { code: "c", quantite: 2 },
      ],
    };
    expect(montantRetenuDevis({ montantTotalHtCents: 100_000, options, choixRetenu })).toBe(
      113_000,
    );
    expect(
      montantRetenuDevis({ montantTotalHtCents: 100_000, options, choixRetenu: { options: [] } }),
    ).toBe(100_000);
  });
  it("choix hors quantiteMax ou option inconnue : lève", () => {
    const options = [opt({ code: "a", deltaHtCents: 1, quantiteMax: 2 })];
    expect(() =>
      montantRetenuDevis({
        montantTotalHtCents: 1,
        options,
        choixRetenu: { options: [{ code: "a", quantite: 3 }] },
      }),
    ).toThrow(RangeError);
    expect(() =>
      montantRetenuDevis({
        montantTotalHtCents: 1,
        options,
        choixRetenu: { options: [{ code: "z", quantite: 1 }] },
      }),
    ).toThrow(RangeError);
    expect(() =>
      montantRetenuDevis({
        montantTotalHtCents: 1,
        options,
        choixRetenu: { options: [{ code: "a", quantite: 1.5 }] },
      }),
    ).toThrow(RangeError);
  });
  it("résultat entier", () => {
    const options = [opt({ code: "a", deltaHtCents: 333, cocheParDefaut: true })];
    expect(Number.isInteger(montantRetenuDevis({ montantTotalHtCents: 1001, options }))).toBe(true);
  });
});
