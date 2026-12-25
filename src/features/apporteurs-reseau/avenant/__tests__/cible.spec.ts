/**
 * L'avenant à proposer d'après la version EN VIGUEUR (avenant n° 2, contrat 2.11).
 * Mutations qui font rougir : lire la version signée au lieu de la version en vigueur (2.6 → 2.8 → 2.11 casse) ;
 * proposer le n° 2 interrupteur éteint ; proposer le n° 2 à un contrat 2.10 ou 2.11.
 */
import { describe, expect, it } from "vitest";

import {
  AVENANT_N1,
  AVENANT_N2,
  avenantPourVersion,
  numeroAvenantDe,
  versionEnVigueur,
} from "../cible";

const enregistre = (versionCible: string, enregistreAt: Date) => ({
  statut: "enregistre",
  versionCible,
  enregistreAt,
  texteContratSha256: "a".repeat(64),
});

const MAINTENANT = new Date("2027-03-10T10:00:00Z");

describe("version en vigueur", () => {
  it("sans avenant : la version signée", () => {
    expect(versionEnVigueur("2.6", null, MAINTENANT)).toBe("2.6");
    expect(versionEnVigueur("2.9", [], MAINTENANT)).toBe("2.9");
  });
  it("avenant n° 1 enregistré, date d'effet atteinte : 2.8", () => {
    expect(
      versionEnVigueur("2.6", [enregistre("2.8", new Date("2027-01-05T09:00:00Z"))], MAINTENANT),
    ).toBe("2.8");
  });
  it("avenant enregistré mais date d'effet pas encore atteinte : la version signée", () => {
    expect(
      versionEnVigueur("2.6", [enregistre("2.8", new Date("2027-04-01T09:00:00Z"))], MAINTENANT),
    ).toBe("2.6");
  });
  it("n° 1 puis n° 2 enregistrés : 2.11", () => {
    expect(
      versionEnVigueur(
        "2.6",
        [
          enregistre("2.8", new Date("2027-01-05T09:00:00Z")),
          enregistre("2.11", new Date("2027-02-05T09:00:00Z")),
        ],
        MAINTENANT,
      ),
    ).toBe("2.11");
  });
  it("une ligne non enregistrée ne compte pas", () => {
    expect(
      versionEnVigueur(
        "2.6",
        [{ statut: "accepte", versionCible: "2.8", enregistreAt: null }],
        MAINTENANT,
      ),
    ).toBe("2.6");
  });
  it("version signée illisible : null", () => {
    expect(versionEnVigueur(null, null, MAINTENANT)).toBeNull();
    expect(versionEnVigueur("abc", null, MAINTENANT)).toBeNull();
  });
});

describe("avenant à proposer", () => {
  it("en vigueur 2.6 : avenant n° 1 (2.8), interrupteur allumé ou non", () => {
    expect(avenantPourVersion("2.6", false)).toEqual(AVENANT_N1);
    expect(avenantPourVersion("2.6", true)).toEqual(AVENANT_N1);
  });
  it("en vigueur 2.8 ou 2.9, allumé : avenant n° 2 (2.11) ; éteint : rien", () => {
    expect(avenantPourVersion("2.8", true)).toEqual(AVENANT_N2);
    expect(avenantPourVersion("2.9", true)).toEqual(AVENANT_N2);
    expect(avenantPourVersion("2.8", false)).toBeNull();
    expect(avenantPourVersion("2.9", false)).toBeNull();
  });
  it("en vigueur 2.10, 2.11 ou plus : rien", () => {
    expect(avenantPourVersion("2.10", true)).toBeNull();
    expect(avenantPourVersion("2.11", true)).toBeNull();
    expect(avenantPourVersion("3.0", true)).toBeNull();
    expect(avenantPourVersion(null, true)).toBeNull();
  });
  it("signé 2.6 puis passé en 2.8 par l'avenant n° 1 : avenant n° 2", () => {
    const v = versionEnVigueur(
      "2.6",
      [enregistre("2.8", new Date("2027-01-05T09:00:00Z"))],
      MAINTENANT,
    );
    expect(avenantPourVersion(v, true)).toEqual(AVENANT_N2);
  });
  it("numéro d'avenant d'une version cible", () => {
    expect(numeroAvenantDe("2.8")).toBe(1);
    expect(numeroAvenantDe("2.11")).toBe(2);
    expect(numeroAvenantDe("2.9")).toBeNull();
  });
});
