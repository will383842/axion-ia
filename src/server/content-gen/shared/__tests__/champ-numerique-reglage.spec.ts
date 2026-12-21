import { describe, expect, it } from "vitest";
import { lireChampNumerique } from "../champ-numerique-reglage";

const o = { libelle: "Jaccard", min: 0, max: 1, actuelle: 0.4 };

describe("lireChampNumerique", () => {
  it("champ vide = valeur actuelle, jamais 0", () => {
    expect(lireChampNumerique("", o)).toEqual({ ok: true, valeur: 0.4 });
    expect(lireChampNumerique("   ", o)).toEqual({ ok: true, valeur: 0.4 });
    expect(lireChampNumerique(null, o)).toEqual({ ok: true, valeur: 0.4 });
  });
  it("0 saisi explicitement reste 0", () => {
    expect(lireChampNumerique("0", o)).toEqual({ ok: true, valeur: 0 });
  });
  it("virgule décimale acceptée", () => {
    expect(lireChampNumerique("0,25", o)).toEqual({ ok: true, valeur: 0.25 });
  });
  it("hors bornes ou non numérique : message clair", () => {
    const a = lireChampNumerique("2", o);
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.message).toContain("entre 0 et 1");
    expect(lireChampNumerique("abc", o).ok).toBe(false);
  });
  it("entier exigé", () => {
    expect(lireChampNumerique("1.5", { ...o, max: 10, entier: true }).ok).toBe(false);
  });
});
