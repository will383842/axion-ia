// Challenges d'apporteurs : la fenêtre d'annonce du mois suivant (règles pures, aucune base).
// Dès le 20, l'annonce du challenge du mois suivant s'ajoute à l'encart en cours. Données FICTIVES.
import { describe, expect, it } from "vitest";

import { annonceVisible, fenetreAnnonce } from "../challenge-regles";

describe("fenetreAnnonce : la fenêtre s'ouvre le 20, pour le mois suivant", () => {
  it("le 19 : rien à annoncer", () => {
    expect(fenetreAnnonce("2026-11-19")).toBeNull();
  });
  it.each([
    ["le 20 : la fenêtre s'ouvre", "2026-11-20"],
    ["le 30 : la fenêtre reste ouverte jusqu'à la fin du mois", "2026-11-30"],
  ])("%s → tout décembre 2026", (_n, aujourdhui) => {
    expect(fenetreAnnonce(aujourdhui)).toEqual({
      debutMin: "2026-12-01",
      debutMax: "2026-12-31",
    });
  });
  it("le 1er du mois suivant : plus rien à annoncer (le mois a commencé)", () => {
    expect(fenetreAnnonce("2026-12-01")).toBeNull();
  });
  it("le 20 décembre : l'année bascule → janvier 2027", () => {
    expect(fenetreAnnonce("2026-12-20")).toEqual({
      debutMin: "2027-01-01",
      debutMax: "2027-01-31",
    });
  });
  it("le 20 janvier 2027 : février 2027 fait 28 jours", () => {
    expect(fenetreAnnonce("2027-01-20")).toEqual({
      debutMin: "2027-02-01",
      debutMax: "2027-02-28",
    });
  });
  it("le 20 janvier 2028 : février 2028 est bissextile (29 jours)", () => {
    expect(fenetreAnnonce("2028-01-20")).toEqual({
      debutMin: "2028-02-01",
      debutMax: "2028-02-29",
    });
  });
  it("le 31 : dernier jour du mois, la fenêtre est encore ouverte", () => {
    expect(fenetreAnnonce("2026-01-31")).toEqual({
      debutMin: "2026-02-01",
      debutMax: "2026-02-28",
    });
  });
});

describe("annonceVisible : publié ET premier jour dans la fenêtre d'annonce", () => {
  const c = (statut: "publie" | "brouillon" | "archive", debutLe: string) => ({
    statut,
    debutLe,
  });

  it.each(["brouillon", "archive"] as const)("%s : jamais annoncé", (statut) => {
    expect(annonceVisible(c(statut, "2026-12-01"), "2026-11-20")).toBe(false);
  });
  it("publié au 1er décembre 2026, vu le 20 novembre : annoncé", () => {
    expect(annonceVisible(c("publie", "2026-12-01"), "2026-11-20")).toBe(true);
  });
  it("publié au 31 décembre 2026, vu le 30 novembre : annoncé (borne incluse)", () => {
    expect(annonceVisible(c("publie", "2026-12-31"), "2026-11-30")).toBe(true);
  });
  it("vu le 19 : trop tôt, rien n'est annoncé", () => {
    expect(annonceVisible(c("publie", "2026-12-01"), "2026-11-19")).toBe(false);
  });
  it("début le 25 novembre (le mois en cours) : ce n'est pas le mois suivant", () => {
    expect(annonceVisible(c("publie", "2026-11-25"), "2026-11-20")).toBe(false);
  });
  it("début le 1er janvier 2027 : trop loin, ce n'est pas le mois suivant", () => {
    expect(annonceVisible(c("publie", "2027-01-01"), "2026-11-20")).toBe(false);
  });
});
