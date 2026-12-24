// @vitest-environment node
import { describe, expect, it } from "vitest";

import { offreFictive } from "./offre-fixtures.spec-util";
import { motifEcheancierRompu } from "./palier-suivant";

/** Échéancier 30/20/50. */
const offre = () => {
  const o = offreFictive();
  return {
    ...o,
    formulesProposees: ["achat" as const],
    automatisations: [],
    abonnement: undefined,
    achat: {
      ...o.achat!,
      lignes: [{ libelle: "L", quantite: 1, prixHtCents: 100000, tauxTvaBps: 2000 }],
      phases: [30, 20, 50].map((p, i) => ({
        rang: i + 1,
        libelle: `Palier ${i + 1}`,
        pourcentage: p,
        declencheur: "signature" as const,
      })),
    },
  };
};

const facture = (numero: string, montantHtCents: number) => ({
  numero,
  montantHtCents,
  statut: "emise",
  avoirs: [],
  payments: [],
});
const eteinte = (numero: string, montantHtCents: number) => ({
  ...facture(numero, montantHtCents),
  avoirs: [{ statut: "emise", montantHtCents: -montantHtCents }],
});

const motif = (
  factures: Parameters<typeof motifEcheancierRompu>[0]["factures"],
  totalHtCents = 100000,
) => motifEcheancierRompu({ offre: offre(), formuleRetenue: "achat", totalHtCents, factures });

describe("motifEcheancierRompu", () => {
  it("aucune facture éteinte → rien à dire, quels que soient les montants", () => {
    expect(motif([facture("F-1", 1)])).toBeNull();
  });

  it("les comptées sont les premiers paliers, au centime (arrondi du devis) → null", () => {
    // 100 001 : paliers 30 000, 20 000, 50 001.
    expect(
      motif([eteinte("F-1", 30000), facture("F-2", 30000), facture("F-3", 20000)], 100001),
    ).toBeNull();
    expect(
      motif(
        [
          eteinte("F-0", 50001),
          facture("F-1", 30000),
          facture("F-2", 20000),
          facture("F-3", 50001),
        ],
        100001,
      ),
    ).toBeNull();
  });

  it("trou : nomme la facture, son montant et le palier attendu", () => {
    const m = motif([eteinte("F-1", 30000), facture("F-2", 20000)]);
    expect(m).toContain("F-2 (200,00 € HT)");
    expect(m).toContain("palier 1/3");
    expect(m).toContain("300,00 € HT");
  });

  it("plus de factures que de paliers → la facture en trop est nommée", () => {
    const m = motif([
      eteinte("F-0", 30000),
      facture("F-1", 30000),
      facture("F-2", 20000),
      facture("F-3", 50000),
      facture("F-4", 100),
    ]);
    expect(m).toContain("F-4");
    expect(m).toContain("en trop");
  });

  const GESTE = "Cette facture porte un geste commercial : voyez le cas avec la comptabilité.";
  const CONSIGNE =
    "Annulez aussi cette facture (avoir total), puis refacturez dans l'ordre de l'échéancier. Si elle est déjà encaissée, elle reste comptée : voyez le cas avec la comptabilité.";

  it.each([
    ["sans avoir", [], CONSIGNE],
    ["geste commercial actif", [{ statut: "emise", gesteCommercial: true }], GESTE],
    ["geste commercial annulé", [{ statut: "annulee", gesteCommercial: true }], CONSIGNE],
    ["avoir partiel ordinaire", [{ statut: "emise", gesteCommercial: false }], CONSIGNE],
  ])("consigne de la facture fautive : %s", (_cas, avoirs, consigne) => {
    const fautive = {
      ...facture("F-2", 20000),
      avoirs: avoirs.map((a) => ({ ...a, montantHtCents: -100 })),
    };
    const m = motif([eteinte("F-1", 30000), fautive]);
    expect(m).toMatch(/^Facturation refusée : .*F-2/);
    expect(m?.endsWith(`(300,00 € HT). ${consigne}`)).toBe(true);
  });
});
