import { describe, expect, it } from "vitest";
import {
  aujourdhuiParis,
  ajouteJours,
  bornesMois,
  debutSemaineLundi,
  ecartJours,
  minuitParisEnUtc,
} from "../dates-paris";

describe("aujourdhuiParis", () => {
  it("bascule au jour suivant à minuit de Paris, pas de UTC", () => {
    // 23:30 UTC le 30/06 = 01:30 le 01/07 à Paris (été, UTC+2)
    expect(aujourdhuiParis(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
    // 23:30 UTC le 30/11 = 00:30 le 01/12 à Paris (hiver, UTC+1)
    expect(aujourdhuiParis(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(aujourdhuiParis(new Date("2026-11-30T22:30:00Z"))).toBe("2026-11-30");
  });

  it("passage à l'heure d'été (dernier dimanche de mars : 29/03/2026)", () => {
    expect(aujourdhuiParis(new Date("2026-03-28T23:30:00Z"))).toBe("2026-03-29"); // UTC+1
    expect(aujourdhuiParis(new Date("2026-03-29T21:59:00Z"))).toBe("2026-03-29"); // UTC+2 : 23:59
    expect(aujourdhuiParis(new Date("2026-03-29T22:00:00Z"))).toBe("2026-03-30");
  });

  it("passage à l'heure d'hiver (dernier dimanche d'octobre : 25/10/2026)", () => {
    expect(aujourdhuiParis(new Date("2026-10-24T22:00:00Z"))).toBe("2026-10-25"); // UTC+2
    expect(aujourdhuiParis(new Date("2026-10-25T22:59:00Z"))).toBe("2026-10-25"); // UTC+1 : 23:59
    expect(aujourdhuiParis(new Date("2026-10-25T23:00:00Z"))).toBe("2026-10-26");
  });
});

describe("bornesMois", () => {
  it("mois de 28, 29, 30 et 31 jours", () => {
    expect(bornesMois(2026, 2)).toEqual({ debut: "2026-02-01", fin: "2026-02-28" });
    expect(bornesMois(2028, 2)).toEqual({ debut: "2028-02-01", fin: "2028-02-29" });
    expect(bornesMois(2026, 4)).toEqual({ debut: "2026-04-01", fin: "2026-04-30" });
    expect(bornesMois(2026, 12)).toEqual({ debut: "2026-12-01", fin: "2026-12-31" });
  });
});

describe("debutSemaineLundi", () => {
  it("un lundi reste lui-même, un dimanche renvoie le lundi précédent", () => {
    expect(debutSemaineLundi("2026-12-14")).toBe("2026-12-14");
    expect(debutSemaineLundi("2026-12-20")).toBe("2026-12-14");
    expect(debutSemaineLundi("2026-12-16")).toBe("2026-12-14");
  });

  it("traverse les bords de mois et d'année, et les changements d'heure", () => {
    expect(debutSemaineLundi("2027-01-01")).toBe("2026-12-28");
    expect(debutSemaineLundi("2026-03-29")).toBe("2026-03-23");
    expect(debutSemaineLundi("2026-10-25")).toBe("2026-10-19");
    expect(debutSemaineLundi("2026-05-01")).toBe("2026-04-27");
  });

  it("entrée invalide : renvoyée telle quelle", () => {
    expect(debutSemaineLundi("n'importe quoi")).toBe("n'importe quoi");
  });
});

describe("minuitParisEnUtc", () => {
  it("hiver : 00:00 à Paris = 23:00 UTC la veille", () => {
    expect(minuitParisEnUtc("2026-12-28").toISOString()).toBe("2026-12-27T23:00:00.000Z");
  });
  it("été : 00:00 à Paris = 22:00 UTC la veille", () => {
    expect(minuitParisEnUtc("2027-07-05").toISOString()).toBe("2027-07-04T22:00:00.000Z");
  });
  it("jours de bascule d'heure (mars et octobre 2027)", () => {
    expect(minuitParisEnUtc("2027-03-28").toISOString()).toBe("2027-03-27T23:00:00.000Z");
    expect(minuitParisEnUtc("2027-03-29").toISOString()).toBe("2027-03-28T22:00:00.000Z");
    expect(minuitParisEnUtc("2027-10-31").toISOString()).toBe("2027-10-30T22:00:00.000Z");
    expect(minuitParisEnUtc("2027-11-01").toISOString()).toBe("2027-10-31T23:00:00.000Z");
  });
  it("jour invalide : erreur", () => {
    expect(() => minuitParisEnUtc("pas-un-jour")).toThrow();
  });
});

describe("ajouteJours / ecartJours", () => {
  it("passe les fins de mois et d'année", () => {
    expect(ajouteJours("2026-12-31", 1)).toBe("2027-01-01");
    expect(ajouteJours("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("mesure un écart en jours", () => {
    expect(ecartJours("2026-12-20", "2027-12-20")).toBe(365);
  });
});
