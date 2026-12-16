import { describe, expect, it } from "vitest";
import { contenusParJourValide, lireContenusParJour } from "./contenus-par-jour";

describe("contenus par jour (assistant de campagne)", () => {
  it("lit une saisie valide telle quelle", () => {
    expect(lireContenusParJour("7")).toBe(7);
    expect(lireContenusParJour("1000")).toBe(1000);
  });
  it("plafonne à 1000 : 1001 ne doit plus atteindre l'étape de lancement", () => {
    expect(lireContenusParJour("1001")).toBe(1000);
    expect(lireContenusParJour("99999")).toBe(1000);
  });
  it("ramène le vide, 0 et l'illisible à 1", () => {
    expect(lireContenusParJour("")).toBe(1);
    expect(lireContenusParJour("0")).toBe(1);
    expect(lireContenusParJour("abc")).toBe(1);
  });
  it("la validité refuse hors bornes et non entiers", () => {
    expect(contenusParJourValide(1001)).toBe(false);
    expect(contenusParJourValide(0)).toBe(false);
    expect(contenusParJourValide(-5)).toBe(false);
    expect(contenusParJourValide(1.5)).toBe(false);
    expect(contenusParJourValide(200)).toBe(true);
  });
});
