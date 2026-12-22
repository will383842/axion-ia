import { describe, expect, it } from "vitest";
import { periodesDepenses } from "../periodes-paris";

describe("periodesDepenses — début de JOUR et de semaine à l'heure de Paris (L6)", () => {
  it("31/12 23:30 Paris (UTC 22:30) : jour du 31, mois de décembre", () => {
    const p = periodesDepenses(new Date("2026-12-31T22:30:00Z"));
    expect(p.debutJour.toISOString()).toBe("2026-12-30T23:00:00.000Z");
    expect(p.debutMois.toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });
  it("01/01 00:30 Paris (UTC 31/12 23:30) : nouveau jour, nouveau mois", () => {
    const p = periodesDepenses(new Date("2026-12-31T23:30:00Z"));
    expect(p.debutJour.toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(p.debutMois.toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });
  it("nuit du changement d'heure d'été (29/03/2026) : minuit Paris = 23:00 UTC la veille ; jour de 23 h", () => {
    const apres = periodesDepenses(new Date("2026-03-29T10:00:00Z"));
    expect(apres.debutJour.toISOString()).toBe("2026-03-28T23:00:00.000Z");
    const veille = periodesDepenses(new Date("2026-03-30T10:00:00Z"));
    expect(veille.debutJour.toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
  it("nuit du changement d'heure d'hiver (25/10/2026) : jour de 25 h", () => {
    expect(periodesDepenses(new Date("2026-10-25T12:00:00Z")).debutJour.toISOString()).toBe(
      "2026-10-24T22:00:00.000Z",
    );
    expect(periodesDepenses(new Date("2026-10-26T12:00:00Z")).debutJour.toISOString()).toBe(
      "2026-10-25T23:00:00.000Z",
    );
  });
  it("lundi 00:30 Paris = nouvelle semaine ; dimanche 23:30 = ancienne", () => {
    const lundi = periodesDepenses(new Date("2026-12-06T23:30:00Z")); // lundi 7 déc. 00:30 Paris
    expect(lundi.debutSemaine.toISOString()).toBe("2026-12-06T23:00:00.000Z");
    const dimanche = periodesDepenses(new Date("2026-12-06T22:30:00Z")); // dimanche 6 déc. 23:30 Paris
    expect(dimanche.debutSemaine.toISOString()).toBe("2026-11-29T23:00:00.000Z");
  });
});
