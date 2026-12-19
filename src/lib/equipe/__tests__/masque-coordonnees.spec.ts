// Masque unique des coordonnées du client : une table, tous les régimes, y compris un régime inconnu.
import { describe, expect, it } from "vitest";

import { coordonneesMasquees } from "../masque-coordonnees";

const PRIS = new Date("2026-12-18T10:00:00Z");

describe("coordonneesMasquees", () => {
  it("régime vide : jamais masqué (ligne ancienne)", () => {
    expect(coordonneesMasquees(null, null)).toBe(false);
    expect(coordonneesMasquees(undefined, null)).toBe(false);
    expect(coordonneesMasquees("", "autre")).toBe(false);
  });
  it("garde_v3 : masqué tant que l'issue n'est pas acceptee", () => {
    expect(coordonneesMasquees("garde_v3", null)).toBe(true);
    expect(coordonneesMasquees("garde_v3", "autre")).toBe(true);
    expect(coordonneesMasquees("garde_v3", "acceptee")).toBe(false);
    // la preuve d'appel n'ouvre rien sous garde_v3
    expect(coordonneesMasquees("garde_v3", null, { appelPrisAt: PRIS })).toBe(true);
  });
  it("appel_v4 : visible seulement si l'appel est pris et la demande pas reprise", () => {
    expect(coordonneesMasquees("appel_v4", null)).toBe(true);
    expect(coordonneesMasquees("appel_v4", "acceptee")).toBe(true);
    expect(coordonneesMasquees("appel_v4", null, { appelPrisAt: null })).toBe(true);
    expect(coordonneesMasquees("appel_v4", null, { appelPrisAt: PRIS })).toBe(false);
    expect(coordonneesMasquees("appel_v4", null, { appelPrisAt: PRIS, repriseAt: null })).toBe(
      false,
    );
    expect(coordonneesMasquees("appel_v4", null, { appelPrisAt: PRIS, repriseAt: PRIS })).toBe(
      true,
    );
  });
  it("régime inconnu : TOUJOURS masqué, même avec issue acceptée et appel pris", () => {
    expect(coordonneesMasquees("regime_futur", null)).toBe(true);
    expect(coordonneesMasquees("regime_futur", "acceptee", { appelPrisAt: PRIS })).toBe(true);
    expect(coordonneesMasquees("APPEL_V4", "acceptee", { appelPrisAt: PRIS })).toBe(true);
    expect(coordonneesMasquees(" ", null)).toBe(true);
  });
});
