/** S1 : une prime nomme son challenge. S2 : une reprise sans avoir est annoncée, hors totaux. */
import { describe, expect, it } from "vitest";

import { calculerReleve } from "../calcul";
import { conditionsLecture } from "../lecture";
import type { CommissionLue } from "../types";
import { commission, piece } from "./fixtures";

const calcul = (commissions: CommissionLue[]) =>
  calculerReleve({
    periode: "2026-10",
    preparationAt: new Date("2026-11-02T08:00:00Z"),
    commissions,
    pieces: [piece()],
  }).contenu;

describe("S1 : prime payée sur la facture de la personne", () => {
  it("nomme le challenge, sans « Base 0,00 € HT » ; montant inchangé", () => {
    const [ligne] = calcul([
      commission({
        activite: "prime_challenge",
        palier: "challenge:x",
        entreprise: null,
        primeTitre: "Challenge de décembre",
        factureHtCents: 0,
        prixPublicHtCents: null,
        montantCents: 200_000,
      }),
    ]).facturees.lignes;
    expect(ligne!.entreprise).toBe("Challenge de décembre");
    expect(ligne!.baseHtCents).toBeNull();
    expect(ligne!.montantHtCents).toBe(200_000);
  });
});

describe("S2 : reprise notée, aucun avoir émis", () => {
  const reprise = commission({
    id: "r-1",
    statut: "reprise",
    montantCents: -13_423,
    autofactureNumero: null,
    autofactureEmiseAt: null,
  });

  it("annoncée hors totaux : aucun total ne change", () => {
    const sans = calcul([commission()]);
    const avec = calcul([commission(), reprise]);
    expect(avec.aDeduireHtCents).toBe(13_423);
    expect(sans.aDeduireHtCents).toBeUndefined();
    expect({ ...avec, aDeduireHtCents: undefined }).toEqual({
      ...sans,
      aDeduireHtCents: undefined,
    });
  });

  it("la lecture charge ces reprises", () => {
    expect(conditionsLecture("2026-10", [])).toContainEqual(
      expect.objectContaining({ statut: "reprise", autofactureNumero: null }),
    );
  });
});
