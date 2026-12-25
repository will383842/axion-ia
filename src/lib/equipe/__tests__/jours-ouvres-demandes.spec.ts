import { describe, expect, it } from "vitest";
import {
  estJourOuvreDemandes,
  estMomentFermeDemandes,
  estVeilleFermeeAMidi,
  jourOuvreApresDemandes,
  jourSuivantOuHeureOuverte,
  joursFeriesDemandes,
  lundiDePentecote,
} from "@/lib/equipe/jours-ouvres-demandes";
import { estJourCivilOuvre, joursFeriesFrance } from "@/lib/jours-ouvres";

describe("lundi de Pentecôte", () => {
  it("est un lundi, présent dans les fériés de métropole, pour 2000 à 2100", () => {
    for (let a = 2000; a <= 2100; a += 1) {
      const j = lundiDePentecote(a);
      expect(new Date(`${j}T00:00:00Z`).getUTCDay()).toBe(1);
      expect(joursFeriesFrance(a)).toContain(j);
    }
  });
  it("dates connues", () => {
    expect(lundiDePentecote(2026)).toBe("2026-05-25");
    expect(lundiDePentecote(2027)).toBe("2027-05-17");
    expect(lundiDePentecote(2028)).toBe("2028-06-05");
  });
  it("lundi 17/05/2027 est ouvré ici, férié dans le calendrier général", () => {
    expect(estJourOuvreDemandes("2027-05-17")).toBe(true);
    expect(estJourCivilOuvre("2027-05-17")).toBe(false);
  });
  it("les dix autres fériés restent chômés", () => {
    const f = joursFeriesDemandes(2027);
    expect(f).toHaveLength(10);
    expect(f).not.toContain("2027-05-17");
    for (const j of f) expect(estJourOuvreDemandes(j)).toBe(false);
  });
});

describe("jours ouvrés des demandes", () => {
  it("week-end fermé, semaine ouverte", () => {
    expect(estJourOuvreDemandes("2026-12-18")).toBe(true);
    expect(estJourOuvreDemandes("2026-12-19")).toBe(false);
    expect(estJourOuvreDemandes("2026-12-20")).toBe(false);
  });
  it("Nouvel An et Noël fermés", () => {
    expect(estJourOuvreDemandes("2027-01-01")).toBe(false);
    expect(estJourOuvreDemandes("2026-12-25")).toBe(false);
  });
  it("jour invalide : erreur", () => {
    expect(() => estJourOuvreDemandes("x")).toThrow();
  });
  it("jour ouvré suivant : saute week-end et fériés, pas la Pentecôte", () => {
    expect(jourOuvreApresDemandes("2026-12-24")).toBe("2026-12-28");
    expect(jourOuvreApresDemandes("2026-12-31")).toBe("2027-01-04");
    expect(jourOuvreApresDemandes("2027-05-14")).toBe("2027-05-17");
    expect(jourOuvreApresDemandes("2027-03-26")).toBe("2027-03-30");
  });
});

describe("demi-journées fermées", () => {
  it("24/12 et 31/12 seulement", () => {
    expect(estVeilleFermeeAMidi("2026-12-24")).toBe(true);
    expect(estVeilleFermeeAMidi("2026-12-31")).toBe(true);
    expect(estVeilleFermeeAMidi("2026-12-23")).toBe(false);
    expect(estVeilleFermeeAMidi("2026-11-24")).toBe(false);
  });
  it("11 h 59 ouvert, 12 h 00 fermé", () => {
    expect(estMomentFermeDemandes("2026-12-24", 11 * 60 + 59)).toBe(false);
    expect(estMomentFermeDemandes("2026-12-24", 12 * 60)).toBe(true);
    expect(estMomentFermeDemandes("2026-12-31", 12 * 60)).toBe(true);
    expect(estMomentFermeDemandes("2026-12-23", 18 * 60)).toBe(false);
    expect(estMomentFermeDemandes("2026-12-26", 10 * 60)).toBe(true);
  });
  it("jour suivant où l'heure est ouverte", () => {
    // mercredi 23/12 18 h : le 24 est fermé à 18 h, le 25 férié, le 26-27 week-end
    expect(jourSuivantOuHeureOuverte("2026-12-23", 18 * 60)).toBe("2026-12-28");
    // 10 h : le 24 est ouvert le matin
    expect(jourSuivantOuHeureOuverte("2026-12-23", 10 * 60)).toBe("2026-12-24");
    expect(jourSuivantOuHeureOuverte("2026-12-30", 18 * 60)).toBe("2027-01-04");
  });
});
