import { describe, expect, it } from "vitest";

import { vueCarteGarde, type GardeEspace } from "../garde-vue";

const base: GardeEspace = {
  id: "d1",
  majAt: new Date("2026-12-16T09:00:00Z"),
  regime: "garde_v3",
  gardeJusquAt: new Date("2026-12-16T17:00:00Z"), // 18 h Paris
  promesseClientAt: new Date("2026-12-16T18:00:00Z"),
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAvantAt: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  repriseAt: null,
  repriseMotif: null,
  verification: null,
  derogationAt: null,
  declarableLe: null,
};
const recue = new Date("2026-12-16T09:05:00Z"); // 10 h 05 Paris

describe("vueCarteGarde", () => {
  it("gardée : heure limite, temps restant, jauge, boutons", () => {
    const v = vueCarteGarde(base, recue, new Date("2026-12-16T13:45:00Z"), true);
    expect(v.etat).toBe("GARDEE");
    expect(v.limite).toBe("18 h 00");
    expect(v.restant).toBe("3 h 15");
    expect(v.pointFrise).toBe(1);
    expect(v.boutons).toBe(true);
    expect(v.pourcentRestant).toBeGreaterThan(0);
    expect(v.pourcentRestant).toBeLessThan(100);
  });
  it("heure passée : plus de bouton, plus de compte à rebours", () => {
    const v = vueCarteGarde(base, recue, new Date("2026-12-16T17:00:00Z"), true);
    expect(v.boutons).toBe(false);
    expect(v.restant).toBeNull();
  });
  it("en console (lecture seule) : jamais de bouton", () => {
    expect(vueCarteGarde(base, recue, new Date("2026-12-16T13:00:00Z"), false).boutons).toBe(false);
  });
  it("réservée : point 3 de la frise, réservation de 60 jours depuis la réception", () => {
    const g = {
      ...base,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "joint",
    };
    const v = vueCarteGarde(g, recue, new Date("2026-12-16T14:00:00Z"), true);
    expect(v.etat).toBe("RESERVEE");
    expect(v.pointFrise).toBe(2);
    expect(v.boutons).toBe(false);
    expect(v.reserveeJusqua?.toISOString().slice(0, 10)).toBe("2027-02-14");
  });
  it("message laissé : état dédié", () => {
    const g = {
      ...base,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "message_laisse",
    };
    expect(vueCarteGarde(g, recue, new Date("2026-12-16T14:00:00Z"), true).etat).toBe(
      "RESERVEE_MESSAGE",
    );
  });
  it("reprise : aucune frise, aucun bouton", () => {
    const g = { ...base, repriseAt: base.gardeJusquAt, repriseMotif: "garde_echue" };
    const v = vueCarteGarde(g, recue, new Date("2026-12-16T18:30:00Z"), true);
    expect(v.etat).toBe("REPRISE");
    expect(v.pointFrise).toBeNull();
    expect(v.boutons).toBe(false);
  });
});
