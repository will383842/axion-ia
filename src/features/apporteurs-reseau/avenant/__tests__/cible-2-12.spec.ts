/** Avenant n° 3 (2.11 → 2.12) : proposé seulement à une 2.11 EN VIGUEUR, interrupteur 2.12 allumé. */
import { describe, expect, it } from "vitest";

import { AVENANT_N3, avenantPourVersion, numeroAvenantDe, versionEnVigueur } from "../cible";

const enregistre = (versionCible: string, jour: string) => ({
  statut: "enregistre",
  versionCible,
  enregistreAt: new Date(`${jour}T09:00:00Z`),
});
const MAINTENANT = new Date("2027-03-01T12:00:00Z");
const cible = (signee: string, avenants: unknown[], allume12: boolean) =>
  avenantPourVersion(versionEnVigueur(signee, avenants, MAINTENANT), true, allume12);

describe("avenant n° 3", () => {
  it("2.11 signée : n° 3 si allumé, rien si éteint (et par défaut)", () => {
    expect(cible("2.11", [], true)).toBe(AVENANT_N3);
    expect(cible("2.11", [], false)).toBeNull();
    expect(avenantPourVersion("2.11", true)).toBeNull();
  });

  it("2.11 par l'avenant n° 2 : n° 3", () => {
    expect(cible("2.9", [enregistre("2.11", "2027-02-01")], true)).toBe(AVENANT_N3);
  });

  it("2.9 avec n° 2 non signé ou refusé (aucune ligne enregistrée en 2.11) : le n° 2, jamais le n° 3", () => {
    for (const statut of ["propose", "decline", "accepte"]) {
      const ligne = { statut, versionCible: "2.11", enregistreAt: null };
      expect(cible("2.9", [ligne], true)).toEqual({ numero: 2, versionCible: "2.11" });
    }
  });

  it("2.10 et 2.12 : rien ; avant 2.8 : n° 1", () => {
    expect(cible("2.10", [], true)).toBeNull();
    expect(cible("2.12", [], true)).toBeNull();
    expect(cible("2.11", [enregistre("2.12", "2027-02-01")], true)).toBeNull();
    expect(cible("2.6", [], true)).toEqual({ numero: 1, versionCible: "2.8" });
  });

  it("le numéro du titre se déduit de la version cible", () => {
    expect(numeroAvenantDe("2.12")).toBe(3);
  });
});
