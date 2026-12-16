import { describe, expect, it } from "vitest";

import {
  echantillonDepuisPoints,
  etalonner,
  intervalleWilson,
  libelleIndexation,
  lireEtalonnage,
  lireImportPages,
} from "../etalonnage-indexation";

const MAINTENANT = new Date("2026-12-16T10:00:00Z");

describe("intervalleWilson", () => {
  it("encadre la part observée et reste dans [0, 100]", () => {
    const w = intervalleWilson(60, 100)!;
    expect(w.bas).toBeGreaterThan(50);
    expect(w.bas).toBeLessThan(60);
    expect(w.haut).toBeGreaterThan(60);
    expect(intervalleWilson(0, 10)!.bas).toBe(0);
    expect(intervalleWilson(10, 10)!.haut).toBe(100);
  });
  it("n nul ou incohérent : null", () => {
    expect(intervalleWilson(0, 0)).toBeNull();
    expect(intervalleWilson(5, 3)).toBeNull();
  });
});

const points = [{ jour: "2026-12-14", motifs: { indexe: 60, explore_non_indexe: 40, exclu: 7 } }];

describe("échantillon et libellé", () => {
  it("donne la taille indexable et l'intervalle", () => {
    const e = echantillonDepuisPoints(points)!;
    expect(e.taille).toBe(100);
    expect(e.part).toBe(60);
    expect(libelleIndexation(e, null)).toMatch(
      /^échantillon de 100 pages : 60 % \(entre \d+ et \d+ %\)$/,
    );
  });
  it("l'import passe en premier", () => {
    const e = echantillonDepuisPoints(points)!;
    expect(libelleIndexation(e, { part: 72, jour: "2026-12-10" })).toMatch(
      /^Export Pages du 2026-12-10 : 72 % · échantillon de 100 pages/,
    );
  });
  it("aucun relevé : null", () => {
    expect(echantillonDepuisPoints([])).toBeNull();
    expect(echantillonDepuisPoints(undefined)).toBeNull();
  });
});

describe("étalonnage", () => {
  const e = echantillonDepuisPoints(points)!;
  it("alerte au-delà de 10 points, pas à 10", () => {
    expect(etalonner(e, { part: 71, jour: "2026-12-10" })?.ecartPoints).toBe(11);
    expect(etalonner(e, { part: 70, jour: "2026-12-10" })).toBeNull();
    expect(etalonner(e, { part: 40, jour: "2026-12-10" })).not.toBeNull();
  });
  it("sans import : rien", () => {
    expect(etalonner(e, null)).toBeNull();
  });
});

const dbImport = (lignes: Array<{ date: string; motif: string; nombre: number }>) =>
  ({
    seoMotifJour: {
      findMany: async () => lignes.map((l) => ({ ...l, date: new Date(`${l.date}T00:00:00Z`) })),
    },
    contentGenConfig: { findUnique: async () => ({ value: { points } }) },
  }) as never;

describe("lecture de l'import", () => {
  it("lit le dernier jour complet", async () => {
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 72 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 28 },
    ]);
    expect(await lireImportPages(db, MAINTENANT)).toEqual({ part: 72, jour: "2026-12-10" });
    expect((await lireEtalonnage(db, MAINTENANT))?.ecartPoints).toBe(12);
  });
  it("sans import, table absente ou erreur : null, sans casser", async () => {
    expect(await lireImportPages(dbImport([]), MAINTENANT)).toBeNull();
    expect(await lireImportPages({} as never, MAINTENANT)).toBeNull();
    const casse = { seoMotifJour: { findMany: async () => Promise.reject(new Error("x")) } };
    expect(await lireImportPages(casse as never, MAINTENANT)).toBeNull();
    expect(await lireEtalonnage({} as never, MAINTENANT)).toBeNull();
  });
});
