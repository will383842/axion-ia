import { classerCouverture } from "../../ecran/indexation";
import { describe, expect, it } from "vitest";

import {
  echantillonDepuisPoints,
  estExclusionVoulue,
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
    // Sans motifs importés, le dénominateur n'est pas comparable : pas d'alerte.
    expect(await lireImportPages(db, MAINTENANT)).toEqual({
      part: 72,
      jour: "2026-12-10",
      comparable: false,
    });
    expect(await lireEtalonnage(db, MAINTENANT)).toBeNull();
  });
  it("sans import, table absente ou erreur : null, sans casser", async () => {
    expect(await lireImportPages(dbImport([]), MAINTENANT)).toBeNull();
    expect(await lireImportPages({} as never, MAINTENANT)).toBeNull();
    const casse = { seoMotifJour: { findMany: async () => Promise.reject(new Error("x")) } };
    expect(await lireImportPages(casse as never, MAINTENANT)).toBeNull();
    expect(await lireEtalonnage({} as never, MAINTENANT)).toBeNull();
  });
});

describe("dénominateur de l'export comparable à l'échantillon", () => {
  it("retire les exclusions voulues (noindex, doublons) du dénominateur", async () => {
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 60 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 80 },
      { date: "2026-12-10", motif: "noindex", nombre: 30 },
      { date: "2026-12-10", motif: "doublon_sans_canonique", nombre: 10 },
      { date: "2026-12-10", motif: "redirection", nombre: 20 },
      { date: "2026-12-10", motif: "explore_non_indexe", nombre: 20 },
    ]);
    // 60 / (140 - 40) = 60 % : même valeur que l'échantillon, donc aucune alerte.
    expect(await lireImportPages(db, MAINTENANT)).toEqual({ part: 60, jour: "2026-12-10" });
    expect(await lireEtalonnage(db, MAINTENANT)).toBeNull();
  });
  it("100 indexées, 100 non indexées dont 80 noindex : 83 %, pas 50 %", async () => {
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 100 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-10", motif: "noindex", nombre: 80 },
      { date: "2026-12-10", motif: "explore_non_indexe", nombre: 20 },
    ]);
    const i = await lireImportPages(db, MAINTENANT);
    expect(Math.round(i!.part)).toBe(83);
  });
  it("canonique ailleurs (canonique_ok) est une exclusion voulue", async () => {
    expect(estExclusionVoulue("canonique_ok")).toBe(true);
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 100 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-10", motif: "canonique_ok", nombre: 80 },
      { date: "2026-12-10", motif: "explore_non_indexe", nombre: 20 },
    ]);
    expect(Math.round((await lireImportPages(db, MAINTENANT))!.part)).toBe(83);
  });
  it("classerCouverture : page alternative avec canonique = exclu", () => {
    expect(classerCouverture(null, "Alternate page with proper canonical tag")).toBe("exclu");
  });
  it("une vraie divergence lève toujours l'alerte", async () => {
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 30 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-10", motif: "noindex", nombre: 30 },
      { date: "2026-12-10", motif: "explore_non_indexe", nombre: 70 },
    ]);
    expect((await lireEtalonnage(db, MAINTENANT))?.ecartPoints).toBe(30);
  });
  it("série à J-3, motifs à J : l'instantané postérieur le plus proche est utilisé", async () => {
    const db = dbImport([
      { date: "2026-12-07", motif: "indexe", nombre: 100 },
      { date: "2026-12-07", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-10", motif: "noindex", nombre: 80 },
      { date: "2026-12-10", motif: "explore_non_indexe", nombre: 20 },
    ]);
    const i = await lireImportPages(db, MAINTENANT);
    expect(i?.comparable).toBeUndefined();
    expect(Math.round(i!.part)).toBe(83);
  });
  it("motifs trop tardifs (> 7 jours) ou antérieurs à la série : non comparable", async () => {
    const tard = dbImport([
      { date: "2026-12-01", motif: "indexe", nombre: 100 },
      { date: "2026-12-01", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-10", motif: "noindex", nombre: 100 },
    ]);
    expect((await lireImportPages(tard, MAINTENANT))?.comparable).toBe(false);
    const avant = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 100 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-05", motif: "noindex", nombre: 100 },
    ]);
    expect((await lireImportPages(avant, MAINTENANT))?.comparable).toBe(false);
  });
  it("un seul motif importé qui ne couvre pas non_indexe : non comparable", async () => {
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 100 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-10", motif: "noindex", nombre: 30 },
    ]);
    const i = await lireImportPages(db, MAINTENANT);
    expect(i).toEqual({ part: 50, jour: "2026-12-10", comparable: false });
    expect(await lireEtalonnage(db, MAINTENANT)).toBeNull();
  });
  it("un jour récent à motif partiel n'écarte pas un jour antérieur comparable", async () => {
    const db = dbImport([
      { date: "2026-12-12", motif: "indexe", nombre: 100 },
      { date: "2026-12-12", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-12", motif: "noindex", nombre: 80 },
      { date: "2026-12-12", motif: "explore_non_indexe", nombre: 20 },
      { date: "2026-12-14", motif: "indexe", nombre: 100 },
      { date: "2026-12-14", motif: "non_indexe", nombre: 100 },
      { date: "2026-12-14", motif: "noindex", nombre: 30 },
    ]);
    const i = await lireImportPages(db, MAINTENANT);
    expect(i?.jour).toBe("2026-12-12");
    expect(i?.comparable).toBeUndefined();
    expect(Math.round(i!.part)).toBe(83);
  });
  it("sans motifs importés : deux valeurs affichées, pas d'alerte", async () => {
    const db = dbImport([
      { date: "2026-12-10", motif: "indexe", nombre: 40 },
      { date: "2026-12-10", motif: "non_indexe", nombre: 60 },
    ]);
    const i = await lireImportPages(db, MAINTENANT);
    expect(i).toEqual({ part: 40, jour: "2026-12-10", comparable: false });
    expect(await lireEtalonnage(db, MAINTENANT)).toBeNull();
    expect(libelleIndexation(echantillonDepuisPoints(points)!, i)).toMatch(
      /^Export Pages du 2026-12-10 : 40 % \(exclusions voulues comprises, non comparable\) · échantillon de 100 pages/,
    );
  });
});

describe("étalonnage : même fraîcheur", () => {
  const ech = (jour: string) =>
    echantillonDepuisPoints([{ jour, motifs: { indexe: 60, explore_non_indexe: 40 } }])!;
  const imp = { part: 10, jour: "2026-12-10" };
  it("échantillon de plus de 35 jours : pas comparé, pas d'alerte", () => {
    expect(etalonner(ech("2026-10-01"), imp, MAINTENANT)).toBeNull();
  });
  it("échantillon à plus de 14 jours de l'export : pas comparé", () => {
    expect(etalonner(ech("2026-11-20"), imp, MAINTENANT)).toBeNull();
  });
  it("échantillon récent et proche de l'export : comparé", () => {
    expect(etalonner(ech("2026-12-14"), imp, MAINTENANT)).not.toBeNull();
  });
});
