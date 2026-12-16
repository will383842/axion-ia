// Correction d'argent (lot 5a) : un apporteur peut porter PLUSIEURS avenants enregistrés (n° 1 puis n° 2).
// La règle d'une déclaration se juge sur l'avenant EN VIGUEUR à la date de sa réservation, jamais sur le dernier.
import { describe, expect, it } from "vitest";

import { avenantEnVigueur, dateEffetAvenant, regleDe, versionAuMoins } from "../regle-attribution";

const N1 = {
  statut: "enregistre",
  enregistreAt: new Date("2026-12-01T10:00:00Z"),
  versionCible: "2.8",
};
const N2 = {
  statut: "enregistre",
  enregistreAt: new Date("2027-02-01T10:00:00Z"),
  versionCible: "2.11",
};
const SIGNATURE_2_6 = { version: "2.6" };
const AVANT_N1 = new Date("2026-11-30T12:00:00Z");
const ENTRE = new Date("2027-01-15T12:00:00Z");
const APRES_N2 = new Date("2027-02-02T12:00:00Z");

// NOTE 5b : la règle de l'avenant n° 2 devra se situer par la date de RÉSERVATION du rendez-vous,
// pas par celle de la déclaration (`recueAt`) : ces tests ne verrouillent que le choix de l'avenant n° 1.
describe("regleDe avec la LISTE des avenants", () => {
  it("avenant n° 1 seul : avant son effet l'ancienne règle, après la règle du rendez-vous", () => {
    expect(regleDe(SIGNATURE_2_6, true, [N1], AVANT_N1)).toBeNull();
    expect(regleDe(SIGNATURE_2_6, true, [N1], ENTRE)).toBe("rendez_vous");
    // Un avenant isolé (hors liste) se lit comme avant.
    expect(regleDe(SIGNATURE_2_6, true, N1, ENTRE)).toBe("rendez_vous");
  });

  it("n° 1 puis n° 2 : une déclaration APRÈS le n° 2 reste régie par le rendez-vous (aucun trou)", () => {
    expect(regleDe(SIGNATURE_2_6, true, [N1, N2], AVANT_N1)).toBeNull();
    expect(regleDe(SIGNATURE_2_6, true, [N1, N2], APRES_N2)).toBe("rendez_vous");
  });

  it("déclaration ENTRE les deux : jugée sur le n° 1 (le dernier avenant seul la jugerait sur l'ancienne règle)", () => {
    expect(regleDe(SIGNATURE_2_6, true, [N1, N2], ENTRE)).toBe("rendez_vous");
    // Régression : lue avec le seul n° 2 (ancien comportement « le dernier gagne »), elle valait null.
    expect(regleDe(SIGNATURE_2_6, true, [N2], ENTRE)).toBeNull();
    expect(avenantEnVigueur([N1, N2], ENTRE)).toBe(N1);
    expect(avenantEnVigueur([N1, N2], APRES_N2)).toBe(N2);
    expect(avenantEnVigueur([N1, N2], AVANT_N1)).toBeNull();
  });

  it("l'ordre de la liste ne compte pas", () => {
    expect(avenantEnVigueur([N2, N1], ENTRE)).toBe(N1);
    expect(regleDe(SIGNATURE_2_6, true, [N2, N1], ENTRE)).toBe("rendez_vous");
  });

  it("la date d'effet de la grille reste celle du PREMIER avenant", () => {
    const effet1 = dateEffetAvenant(N1);
    expect(effet1).not.toBeNull();
    expect(dateEffetAvenant([N1, N2])).toEqual(effet1);
    expect(dateEffetAvenant([N2, N1])).toEqual(effet1);
    expect(dateEffetAvenant([])).toBeNull();
  });

  it("une liste sans avenant lisible : ancienne règle, sans exiger de date", () => {
    expect(regleDe(SIGNATURE_2_6, true, [], undefined)).toBeNull();
    expect(regleDe(SIGNATURE_2_6, true, [{ statut: "accepte" }], undefined)).toBeNull();
  });

  it("un avenant enregistré sans recueAt lève toujours une erreur claire", () => {
    expect(() => regleDe(SIGNATURE_2_6, true, [N1, N2])).toThrow(/recueAt/);
  });

  it("versionAuMoins lit tous les avenants de la liste", () => {
    expect(versionAuMoins(SIGNATURE_2_6, "2.8", [N1, N2])).toBe(true);
    expect(versionAuMoins(SIGNATURE_2_6, "2.11", [N1, N2])).toBe(true);
    expect(versionAuMoins(SIGNATURE_2_6, "2.11", [N1])).toBe(false);
  });

  it("l'interrupteur éteint et le contrat signé en 2.8 priment comme avant", () => {
    expect(regleDe(SIGNATURE_2_6, false, [N1, N2], ENTRE)).toBeNull();
    expect(regleDe({ version: "2.8" }, true, [N1, N2], AVANT_N1)).toBe("rendez_vous");
  });
});
