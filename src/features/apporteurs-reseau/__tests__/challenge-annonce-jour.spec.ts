// Challenges d'apporteurs : le JOUR de l'annonce par e-mail (règles pures, aucune base).
// Jour d'annonce = le plus tardif de deux jours : le jour (de Paris) de la décision d'annoncer, et le 20 du
// mois qui précède le premier jour du challenge. Données FICTIVES.
//
// Décision du dirigeant : publié après le 20, l'annonce part DÈS la publication, pas au passage du lendemain.
// Ce module ne connaît que des jours : il ne contient rien qui décale l'annonce d'un jour.
import { describe, expect, it } from "vitest";

import { annonceDansSaFenetre, annonceVisible, jourAnnonce } from "../challenge-regles";

const c = (debutLe: string, decidee: string) => ({
  debutLe,
  annonceDecideeAt: new Date(decidee),
});

describe("jourAnnonce : les cinq cas du plan (§ 3.1)", () => {
  it.each([
    ["publié avant le 20", "2027-01-01", "2026-12-10T10:00:00Z", "2026-12-20"],
    [
      "publié après le 20 : le jour même de la publication",
      "2027-01-01",
      "2026-12-24T10:00:00Z",
      "2026-12-24",
    ],
    ["publié le 1er du mois", "2027-01-01", "2027-01-01T10:00:00Z", "2027-01-01"],
    ["publié en cours de mois", "2027-01-01", "2027-01-09T10:00:00Z", "2027-01-09"],
    ["publié très en avance", "2027-01-01", "2026-11-25T10:00:00Z", "2026-12-20"],
  ])("%s", (_n, debut, decidee, attendu) => {
    expect(jourAnnonce(c(debut, decidee))).toBe(attendu);
  });
  it("un challenge qui commence en janvier : le mois précédent est décembre de l'année d'avant", () => {
    expect(jourAnnonce(c("2027-01-15", "2026-11-02T10:00:00Z"))).toBe("2026-12-20");
  });
  it("un challenge qui commence en milieu de mois : le 20 du mois précédent, pas du mois en cours", () => {
    expect(jourAnnonce(c("2027-03-15", "2027-01-05T10:00:00Z"))).toBe("2027-02-20");
  });
  it("décidé à 0 h 30 à Paris (23 h 30 UTC la veille) : c'est le jour de Paris qui compte", () => {
    expect(jourAnnonce(c("2027-01-01", "2026-12-24T23:30:00Z"))).toBe("2026-12-25");
    // Été (UTC+2) : 22 h 30 UTC = 0 h 30 le lendemain à Paris.
    expect(jourAnnonce(c("2027-08-01", "2027-07-24T22:30:00Z"))).toBe("2027-07-25");
  });
  it("décidé à 23 h 30 à Paris : le jour de Paris, pas le lendemain", () => {
    expect(jourAnnonce(c("2027-01-01", "2026-12-24T22:30:00Z"))).toBe("2026-12-24");
  });
});

describe("annonceDansSaFenetre : le jour d'annonce et les trois jours suivants", () => {
  const ch = {
    debutLe: "2027-01-01",
    finLe: "2027-01-31",
    annonceDecideeAt: new Date("2026-12-10T10:00:00Z"),
  };
  it("faux avant le jour d'annonce", () => {
    expect(annonceDansSaFenetre(ch, "2026-12-19")).toBe(false);
  });
  it.each(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"])("vrai le %s", (j) => {
    expect(annonceDansSaFenetre(ch, j)).toBe(true);
  });
  it("faux le quatrième jour après", () => {
    expect(annonceDansSaFenetre(ch, "2026-12-24")).toBe(false);
  });
  it("la fenêtre traverse la fin du mois et de l'année", () => {
    const tard = { ...ch, annonceDecideeAt: new Date("2026-12-30T10:00:00Z") };
    expect(annonceDansSaFenetre(tard, "2027-01-02")).toBe(true);
    expect(annonceDansSaFenetre(tard, "2027-01-03")).toBe(false);
  });
  it("publié après le 20 : la fenêtre s'ouvre le jour de la publication", () => {
    const apres = { ...ch, annonceDecideeAt: new Date("2026-12-24T10:00:00Z") };
    expect(annonceDansSaFenetre(apres, "2026-12-23")).toBe(false);
    expect(annonceDansSaFenetre(apres, "2026-12-24")).toBe(true);
  });
  it("faux après la fin du challenge, même dans les trois jours", () => {
    const court = {
      debutLe: "2027-01-01",
      finLe: "2027-01-01",
      annonceDecideeAt: new Date("2027-01-01T10:00:00Z"),
    };
    expect(annonceDansSaFenetre(court, "2027-01-01")).toBe(true);
    expect(annonceDansSaFenetre(court, "2027-01-02")).toBe(false);
  });
});

describe("accord avec l'encart « À venir » (même jour d'ouverture)", () => {
  it.each([
    ["2027-01-01", "2026-11-25T10:00:00Z"],
    ["2027-01-01", "2026-12-10T10:00:00Z"],
    ["2027-01-01", "2026-12-24T10:00:00Z"],
    ["2027-03-15", "2027-01-05T10:00:00Z"],
    ["2027-03-01", "2027-02-27T10:00:00Z"],
  ])(
    "challenge de %s décidé le %s : le jour d'annonce, l'encart est visible ou le challenge a commencé",
    (debut, decidee) => {
      const ch = c(debut, decidee);
      const jour = jourAnnonce(ch);
      expect(annonceVisible({ statut: "publie", debutLe: debut }, jour) || debut <= jour).toBe(
        true,
      );
    },
  );
});
