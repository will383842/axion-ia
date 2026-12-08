import { describe, it, expect } from "vitest";
import { periodesDepenses } from "../periodes-paris";

describe("périodes de dépenses à l'heure de Paris", () => {
  it("hiver : le mois commence à 23 h UTC la veille (UTC+1)", () => {
    const p = periodesDepenses(new Date("2026-12-07T10:00:00Z"));
    expect(p.debutMois.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(p.moisParis).toBe("2026-12");
  });

  it("été : le mois commence à 22 h UTC la veille (UTC+2)", () => {
    const p = periodesDepenses(new Date("2026-07-15T10:00:00Z"));
    expect(p.debutMois.toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });

  it("23 h 30 UTC le 30 novembre = déjà décembre à Paris", () => {
    const p = periodesDepenses(new Date("2026-11-30T23:30:00Z"));
    expect(p.moisParis).toBe("2026-12");
    expect(p.debutMois.toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });

  it("semaine ISO : lundi 00:00 de Paris (lundi 7 décembre 2026 = S50)", () => {
    const p = periodesDepenses(new Date("2026-12-09T12:00:00Z"));
    expect(p.semaineIso).toBe("2026-W50");
    expect(p.debutSemaine.toISOString()).toBe("2026-12-06T23:00:00.000Z");
  });

  it("dimanche soir à Paris = encore la semaine précédente", () => {
    // dimanche 6 déc. 2026 à 22 h 59 UTC = 23 h 59 à Paris
    const p = periodesDepenses(new Date("2026-12-06T22:59:00Z"));
    expect(p.semaineIso).toBe("2026-W49");
  });

  it("changement d'heure : semaine du 25 octobre 2026 (retour à l'heure d'hiver)", () => {
    const p = periodesDepenses(new Date("2026-10-28T12:00:00Z"));
    // lundi 26 oct. 00:00 Paris = UTC+1 (l'heure d'hiver a commencé le dimanche 25)
    expect(p.debutSemaine.toISOString()).toBe("2026-10-25T23:00:00.000Z");
  });

  it("semaine ISO à cheval sur l'année : 1er janvier 2027 = S53 de 2026", () => {
    expect(periodesDepenses(new Date("2027-01-01T12:00:00Z")).semaineIso).toBe("2026-W53");
  });

  it("7 jours glissants = 168 h exactes", () => {
    const n = new Date("2026-12-07T10:00:00Z");
    expect(n.getTime() - periodesDepenses(n).depuis7j.getTime()).toBe(7 * 86_400_000);
  });
});
