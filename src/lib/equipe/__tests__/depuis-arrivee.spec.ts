import { describe, expect, it } from "vitest";
import { arriveeDepuis, mentionDepuis, roleCollaborateur } from "../depuis-arrivee";

describe("arriveeDepuis", () => {
  it("rend rien sans date", () => {
    expect(arriveeDepuis(null)).toBeNull();
    expect(arriveeDepuis(undefined)).toBeNull();
    expect(arriveeDepuis(new Date("pas une date"))).toBeNull();
  });

  it("mois et année, jamais le jour", () => {
    const a = arriveeDepuis(new Date("2026-12-14T10:00:00Z"))!;
    expect(a.moisAnnee).toBe("décembre 2026");
    expect(a.moisAnneeCourt).toBe("déc. 2026");
    expect(a.aaaaMm).toBe("2026-12");
    expect(a.annee).toBe(2026);
    expect(JSON.stringify(a)).not.toMatch(/\b14\b/);
  });

  it("bord de mois : le 1er à 00 h 30 Paris (30 en UTC) est le mois suivant", () => {
    // 2026-12-01 00:30 à Paris (UTC+1) = 2026-11-30 23:30 UTC
    const a = arriveeDepuis(new Date("2026-11-30T23:30:00Z"))!;
    expect(a.aaaaMm).toBe("2026-12");
    expect(a.moisAnnee).toBe("décembre 2026");
  });

  it("bord d'année : le 1er janvier à 00 h 30 Paris est l'année suivante", () => {
    const a = arriveeDepuis(new Date("2026-12-31T23:30:00Z"))!;
    expect(a.aaaaMm).toBe("2027-01");
    expect(a.annee).toBe(2027);
  });

  it("le dernier jour du mois à 23 h Paris reste dans le mois", () => {
    const a = arriveeDepuis(new Date("2026-12-31T22:00:00Z"))!;
    expect(a.aaaaMm).toBe("2026-12");
  });

  it("été : heure d'été (UTC+2)", () => {
    const a = arriveeDepuis(new Date("2026-06-30T22:30:00Z"))!;
    expect(a.aaaaMm).toBe("2026-07");
    expect(a.moisAnnee).toBe("juillet 2026");
  });
});

describe("mentionDepuis", () => {
  const a = arriveeDepuis(new Date("2026-12-14T10:00:00Z"));
  it("accord féminin, masculin, neutre", () => {
    expect(mentionDepuis("f", a)).toBe("Collaboratrice d'Axion-IA.com depuis décembre 2026");
    expect(mentionDepuis("m", a)).toBe("Collaborateur d'Axion-IA.com depuis décembre 2026");
    expect(mentionDepuis("n", a)).toBe(
      "Collaboratrice ou collaborateur d'Axion-IA.com depuis décembre 2026",
    );
  });
  it("sans date : rien", () => {
    expect(mentionDepuis("f", null)).toBeNull();
  });
  it("rôle seul", () => {
    expect(roleCollaborateur("f")).toBe("Collaboratrice d'Axion-IA.com");
  });
});
