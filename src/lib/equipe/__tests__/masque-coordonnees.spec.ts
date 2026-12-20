// Masque unique des coordonnées du client : une table, tous les régimes, y compris un régime inconnu.
import { describe, expect, it } from "vitest";

import { coordonneesMasquees } from "../masque-coordonnees";

const PRIS = new Date("2026-12-18T10:00:00Z");
const LIMITE = new Date("2026-12-18T14:00:00Z");
const AVANT = new Date("2026-12-18T13:59:59Z");
const APRES = new Date("2026-12-18T14:00:01Z");
const NOW = AVANT;

describe("coordonneesMasquees", () => {
  it("régime vide : jamais masqué (ligne ancienne)", () => {
    expect(coordonneesMasquees(null, null, {}, NOW)).toBe(false);
    expect(coordonneesMasquees(undefined, null, {}, NOW)).toBe(false);
    expect(coordonneesMasquees("", "autre", {}, NOW)).toBe(false);
  });
  it("garde_v3 : masqué tant que l'issue n'est pas acceptee", () => {
    expect(coordonneesMasquees("garde_v3", null, {}, NOW)).toBe(true);
    expect(coordonneesMasquees("garde_v3", "autre", {}, NOW)).toBe(true);
    expect(coordonneesMasquees("garde_v3", "acceptee", {}, NOW)).toBe(false);
    // la preuve d'appel n'ouvre rien sous garde_v3
    expect(coordonneesMasquees("garde_v3", null, { appelPrisAt: PRIS }, NOW)).toBe(true);
  });
  it("appel_v4 : masqué sans prise, ou si l'équipe a repris", () => {
    expect(coordonneesMasquees("appel_v4", null, {}, NOW)).toBe(true);
    expect(coordonneesMasquees("appel_v4", "acceptee", {}, NOW)).toBe(true);
    const base = { appelPrisAt: null, appelJusquAt: LIMITE };
    expect(coordonneesMasquees("appel_v4", null, base, NOW)).toBe(true);
    const repris = { appelPrisAt: PRIS, appelJusquAt: LIMITE, repriseAt: PRIS };
    expect(coordonneesMasquees("appel_v4", null, repris, NOW)).toBe(true);
    expect(coordonneesMasquees("appel_v4", null, { ...repris, appelContactId: "c1" }, NOW)).toBe(
      true,
    );
  });
  it("appel_v4 pris : visible avant l'heure limite", () => {
    const l = { appelPrisAt: PRIS, repriseAt: null, appelJusquAt: LIMITE };
    expect(coordonneesMasquees("appel_v4", null, l, AVANT)).toBe(false);
  });
  it("appel_v4 pris : masqué exactement à l'heure limite et après, sans contact", () => {
    const l = { appelPrisAt: PRIS, repriseAt: null, appelJusquAt: LIMITE };
    expect(coordonneesMasquees("appel_v4", null, l, LIMITE)).toBe(true);
    expect(coordonneesMasquees("appel_v4", null, l, APRES)).toBe(true);
  });
  it("appel_v4 pris : heure limite absente sans contact = masqué", () => {
    expect(coordonneesMasquees("appel_v4", null, { appelPrisAt: PRIS }, NOW)).toBe(true);
    const l = { appelPrisAt: PRIS, appelJusquAt: null, appelContactId: null };
    expect(coordonneesMasquees("appel_v4", null, l, NOW)).toBe(true);
  });
  it("appel_v4 pris avec contact posé : visible même après l'heure, sauf reprise", () => {
    const l = { appelPrisAt: PRIS, appelJusquAt: LIMITE, appelContactId: "c1" };
    expect(coordonneesMasquees("appel_v4", null, l, APRES)).toBe(false);
    expect(
      coordonneesMasquees("appel_v4", null, { appelPrisAt: PRIS, appelContactId: "c1" }, NOW),
    ).toBe(false);
    expect(coordonneesMasquees("appel_v4", null, { ...l, repriseAt: APRES }, APRES)).toBe(true);
  });
  it("régime inconnu : TOUJOURS masqué, même avec issue acceptée et appel pris", () => {
    const l = { appelPrisAt: PRIS, appelJusquAt: LIMITE, appelContactId: "c1" };
    expect(coordonneesMasquees("regime_futur", null, {}, NOW)).toBe(true);
    expect(coordonneesMasquees("regime_futur", "acceptee", l, NOW)).toBe(true);
    expect(coordonneesMasquees("APPEL_V4", "acceptee", l, NOW)).toBe(true);
    expect(coordonneesMasquees(" ", null, {}, NOW)).toBe(true);
  });
});

describe("coordonneesMasquees : reprise par Axion-IA.com, tous régimes", () => {
  it("régime vide : visible, puis masqué dès que la demande est reprise ou terminée", () => {
    expect(coordonneesMasquees(null, null, { repriseAt: null }, NOW)).toBe(false);
    expect(coordonneesMasquees(null, null, { repriseAt: PRIS }, NOW)).toBe(true);
    expect(coordonneesMasquees("", null, { terminee: true }, NOW)).toBe(true);
  });
  it("garde_v3 acceptée : masquée après une reprise", () => {
    expect(coordonneesMasquees("garde_v3", "acceptee", {}, NOW)).toBe(false);
    expect(coordonneesMasquees("garde_v3", "acceptee", { repriseAt: PRIS }, NOW)).toBe(true);
    expect(coordonneesMasquees("garde_v3", "acceptee", { terminee: true }, NOW)).toBe(true);
  });
});
