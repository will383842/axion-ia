import { describe, expect, it } from "vitest";
import {
  PAGES_CONSOLE,
  PAGES_REGLAGE,
  cleFiche,
  lienCampagne,
  lienConsole,
  lienConsoleAxion,
  lienFiche,
  lienReglage,
  lireCleFiche,
  lireCleFicheUrl,
} from "../liens";

const P = "pfx-essai";

describe("liens de la console contenus", () => {
  it("six pages, dans l'ordre du menu", () => {
    expect(PAGES_CONSOLE).toEqual([
      "accueil",
      "relire",
      "campagnes",
      "calendrier",
      "publies",
      "reglages",
    ]);
  });

  it("lienConsole : chemin, requête encodée, ancre", () => {
    expect(lienConsole(P, "accueil")).toBe(`/fr/${P}/contenus`);
    expect(lienConsole(P, "relire")).toBe(`/fr/${P}/contenus/relire`);
    expect(lienConsole(P, "relire", { filtre: "villes" })).toBe(
      `/fr/${P}/contenus/relire?filtre=villes`,
    );
    expect(lienConsole(P, "calendrier", { mois: "2027-01", vide: undefined, x: "" })).toBe(
      `/fr/${P}/contenus/calendrier?mois=2027-01`,
    );
    expect(lienConsole(P, "campagnes", undefined, "nouvelle")).toBe(
      `/fr/${P}/contenus/campagnes#nouvelle`,
    );
    expect(lienConsole(P, "relire", { filtre: "a b&c" })).toBe(
      `/fr/${P}/contenus/relire?filtre=a+b%26c`,
    );
  });

  it("clé de fiche : aller-retour pour les trois genres", () => {
    for (const g of ["a", "j", "s"] as const) {
      const cle = cleFiche(g, "abc-123");
      expect(cle).toBe(`${g}-abc-123`);
      expect(lireCleFiche(cle)).toEqual({ genre: g, id: "abc-123" });
    }
    expect(lireCleFiche("s-E01")).toEqual({ genre: "s", id: "E01" });
  });

  it("clé de fiche : refuse tout le reste", () => {
    for (const mauvaise of [
      "",
      "x-1",
      "a-",
      "a_1",
      "a-../etc",
      "a-1/2",
      "j-1 2",
      "a-" + "z".repeat(65),
    ]) {
      expect(lireCleFiche(mauvaise)).toBeNull();
    }
  });

  it("lienFiche et retour vers la console Axion-IA.com", () => {
    expect(lienFiche(P, "j-42")).toBe(`/fr/${P}/contenus/article/j-42`);
    expect(lienConsoleAxion(P)).toBe(`/fr/${P}`);
  });
});

describe("pages intérieures de la console", () => {
  it("fiche d'une campagne : identifiant encodé, requête et ancre", () => {
    expect(lienCampagne(P, "c1")).toBe(`/fr/${P}/contenus/campagnes/c1`);
    expect(lienCampagne(P, "a/b", { ajouter: 3, vide: "" }, "articles")).toBe(
      `/fr/${P}/contenus/campagnes/a%2Fb?ajouter=3#articles`,
    );
  });

  it("les six réglages restent dans la nouvelle console", () => {
    expect(PAGES_REGLAGE.map((n) => lienReglage(P, n))).toEqual([
      `/fr/${P}/contenus/reglages/rythme`,
      `/fr/${P}/contenus/reglages/mots-cles`,
      `/fr/${P}/contenus/reglages/sources`,
      `/fr/${P}/contenus/reglages/photos`,
      `/fr/${P}/contenus/reglages/connaissances`,
      `/fr/${P}/contenus/reglages/phrases`,
    ]);
  });
});

describe("lireCleFicheUrl", () => {
  it("un pourcent seul vaut null", () => {
    expect(lireCleFicheUrl("%")).toBeNull();
  });
});
