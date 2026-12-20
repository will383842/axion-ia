import { describe, expect, it } from "vitest";
import { aujourdhuiParis, bornesMois, debutSemaineLundi } from "../dates-paris";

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
