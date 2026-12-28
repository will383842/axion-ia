import { describe, expect, it } from "vitest";

import { calculerReleve } from "../calcul";
import { commission, piece } from "./fixtures";

const NUMERO = "AXI-APP-2026-0001";

function statut(figee?: Date, echeanceContrat?: Date) {
  const { contenu } = calculerReleve({
    periode: "2026-10",
    preparationAt: new Date("2026-11-02T08:00:00Z"),
    commissions: [
      commission({
        statut: "due",
        verseeAt: null,
        autofactureNumero: NUMERO,
        autofactureEmiseAt: new Date("2026-10-15T10:00:00Z"),
        encaissementIntegralAt: new Date("2026-10-01T10:00:00Z"),
        ...(echeanceContrat ? { echeanceContrat } : {}),
      }),
    ],
    pieces: [piece({ numero: NUMERO, ...(figee ? { echeanceAt: figee } : {}) })],
  });
  return contenu.facturees.lignes[0]!.statut;
}

describe("relevé : échéance figée sur la pièce (art. 5.4)", () => {
  it("sans date figée : 30 jours après le paiement du client, comme avant", () => {
    expect(statut()).toEqual({ code: "facturee", echeanceLe: "2026-10-31" });
  });

  it("avec date figée : la date de la pièce", () => {
    expect(statut(new Date("2026-11-14T12:00:00Z"))).toEqual({
      code: "facturee",
      echeanceLe: "2026-11-14",
    });
  });

  it("avec date figée ET date du contrat : la date de la pièce", () => {
    expect(
      statut(new Date("2026-12-10T12:00:00Z"), new Date("2026-11-10T12:00:00Z")),
    ).toMatchObject({ echeanceLe: "2026-12-10" });
  });
});
