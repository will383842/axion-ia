import { describe, it, expect } from "vitest";
import {
  BASCULE,
  ajouterJoursPiece,
  anneePiece,
  dateFrPiece,
  debutAnneePiece,
  jourPiece,
} from "@/lib/dates-pieces";

const d = (iso: string): Date => new Date(iso);
/** 0 h 30 à Paris. */
const NOUVEL_AN = d("2026-12-31T23:30:00Z");
const ETE = d("2027-06-30T22:30:00Z");
/** 10/10/2027 à 0 h 30 : le délai de 30 jours traverse le passage à l'heure d'hiver. */
const AVANT_HIVER = d("2027-10-09T22:30:00Z");

describe("dates des pièces", () => {
  it("lit les nouvelles pièces à l'heure de Paris", () => {
    expect(dateFrPiece(NOUVEL_AN)).toBe("01/01/2027");
    expect(anneePiece(NOUVEL_AN)).toBe(2027);
    expect(dateFrPiece(ajouterJoursPiece(NOUVEL_AN, 30), NOUVEL_AN)).toBe("31/01/2027");
    expect(jourPiece(ETE)).toBe("2027-07-01");
    expect(dateFrPiece(ajouterJoursPiece(ETE, 30), ETE)).toBe("31/07/2027");
  });

  it("ne perd pas un jour au changement d'heure", () => {
    expect(jourPiece(AVANT_HIVER)).toBe("2027-10-10");
    const echeance = ajouterJoursPiece(AVANT_HIVER, 30);
    expect(jourPiece(echeance, AVANT_HIVER)).toBe("2027-11-09");
    expect(echeance.toISOString()).toBe("2027-11-08T23:30:00.000Z");
  });

  it("garde en UTC une pièce émise avant la bascule, échéance comprise", () => {
    const ancienne = d("2026-06-30T22:30:00Z");
    expect(dateFrPiece(ancienne)).toBe("30/06/2026");
    const echeance = ajouterJoursPiece(ancienne, 30);
    expect(echeance.toISOString()).toBe("2026-07-30T22:30:00.000Z");
    expect(dateFrPiece(echeance, ancienne)).toBe("30/07/2026");
    // Échéance postérieure à la bascule : l'émission décide toujours.
    const veille = d("2026-12-30T23:30:00Z");
    expect(dateFrPiece(d("2027-01-29T23:30:00Z"), veille)).toBe("29/01/2027");
    expect(anneePiece(veille)).toBe(2026);
  });

  it("bascule à l'instant dit", () => {
    expect(BASCULE.toISOString()).toBe("2026-12-31T11:00:00.000Z");
  });

  it("borne les exercices sur le même calendrier que les pièces", () => {
    expect(debutAnneePiece(2026).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(debutAnneePiece(2027).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(debutAnneePiece(2028).toISOString()).toBe("2027-12-31T23:00:00.000Z");
  });
});
