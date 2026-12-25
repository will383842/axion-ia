import { describe, expect, it } from "vitest";
import {
  DELAI_MAX_PANNE_MS,
  preuveAbsenteParPanne,
  verdictFactCheckRendu,
} from "./preuve-en-panne";

const maintenant = new Date("2026-12-21T12:00:00Z");
const recent = new Date(maintenant.getTime() - 60 * 60 * 1000);

describe("C44 lot 2 : preuve de fact-check absente par panne", () => {
  it("aucune ligne de fact-check au journal : panne, on reporte", () => {
    expect(preuveAbsenteParPanne({ lignes: [], creeLe: recent, maintenant })).toBe(true);
  });
  it("fact-check indisponible (erreur technique) : panne", () => {
    const lignes = [
      {
        message: "Fact-check par Claude : Fact-check par Claude indisponible : article NON vérifié",
        metadata: { erreur: true },
      },
    ];
    expect(verdictFactCheckRendu(lignes)).toBe(false);
    expect(preuveAbsenteParPanne({ lignes, creeLe: recent, maintenant })).toBe(true);
  });
  it("verdict rendu avec réserves : pas une panne, l'article reste retenu", () => {
    const lignes = [
      { message: "Fact-check par Claude : 2 affirmation(s) non vérifiée(s)", metadata: {} },
    ];
    expect(preuveAbsenteParPanne({ lignes, creeLe: recent, maintenant })).toBe(false);
  });
  it("panne qui dure plus de 6 h : retour à la relecture humaine", () => {
    const vieux = new Date(maintenant.getTime() - DELAI_MAX_PANNE_MS - 1000);
    expect(preuveAbsenteParPanne({ lignes: [], creeLe: vieux, maintenant })).toBe(false);
  });
});
