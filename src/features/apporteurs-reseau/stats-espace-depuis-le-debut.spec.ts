// DS-10 : la période « depuis le début » et le décalage d'une période, en fonctions PURES.
import { describe, expect, it } from "vitest";

import {
  assemblerStats,
  maintenantDecale,
  moisDeLaPeriode,
  moisDepuisLeDebut,
  periodeActiviteDepuis,
} from "./stats-espace";

describe("periodeActiviteDepuis", () => {
  it.each([
    ["3", "3"],
    ["6", "6"],
    ["12", "12"],
    ["tout", "tout"],
  ])("« %s » est retenu", (brut, attendu) => expect(periodeActiviteDepuis(brut)).toBe(attendu));

  it.each([undefined, "", "7", "TOUT", "tout ", ["3"], null, "1000"])(
    "%j inconnu : six mois",
    (brut) => expect(periodeActiviteDepuis(brut)).toBe("6"),
  );
});

describe("moisDepuisLeDebut", () => {
  const MAINTENANT = new Date("2026-12-10T10:00:00Z");

  it("compte le mois d'arrivée et le mois courant", () => {
    expect(moisDepuisLeDebut(MAINTENANT, new Date("2026-03-14T10:00:00Z"))).toBe(10);
    expect(moisDepuisLeDebut(MAINTENANT, new Date("2026-12-01T10:00:00Z"))).toBe(1);
  });
  it("jamais plus de 24 mois, jamais moins de 1", () => {
    expect(moisDepuisLeDebut(MAINTENANT, new Date("2019-01-01T10:00:00Z"))).toBe(24);
    expect(moisDepuisLeDebut(MAINTENANT, new Date("2027-05-01T10:00:00Z"))).toBe(1);
  });
  it("date inconnue ou illisible : douze mois", () => {
    expect(moisDepuisLeDebut(MAINTENANT, null)).toBe(12);
    expect(moisDepuisLeDebut(MAINTENANT, undefined)).toBe(12);
    expect(moisDepuisLeDebut(MAINTENANT, "pas une date")).toBe(12);
  });
  it("accepte une date en texte", () => {
    expect(moisDepuisLeDebut(MAINTENANT, "2026-03-14T10:00:00Z")).toBe(10);
  });
});

describe("maintenantDecale : la fenêtre d'AVANT", () => {
  it("décale d'autant de mois que la période, à l'heure de Paris", () => {
    const maintenant = new Date("2026-12-10T10:00:00Z");
    const avant = maintenantDecale(maintenant, 6);
    expect(moisDeLaPeriode(avant, 6)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
    ]);
    expect(moisDeLaPeriode(maintenant, 6)[0]).toBe("2026-07");
  });
  it("le 31 mars + 1 mois ne saute pas de mois", () => {
    const avant = maintenantDecale(new Date("2026-03-31T10:00:00Z"), 1);
    expect(moisDeLaPeriode(avant, 1)).toEqual(["2026-02"]);
  });
});

describe("assemblerStats accepte une durée en mois quelconque", () => {
  it("10 mois : dix colonnes, la dernière est le mois courant", () => {
    const vue = assemblerStats("a", new Date("2026-12-10T10:00:00Z"), 10, [], [], [], false);
    expect(vue.mois).toHaveLength(10);
    expect(vue.mois[9]?.cle).toBe("2026-12");
    expect(vue.mois[0]?.cle).toBe("2026-03");
    expect(vue.periode).toBe(10);
  });
});
