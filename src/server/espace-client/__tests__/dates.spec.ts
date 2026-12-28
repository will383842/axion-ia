// @vitest-environment node
/** Espace client (ADR 0086, lot L9) : les dates à venir, au jour de Paris. */
import { describe, expect, it } from "vitest";

import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

import { datesAVenir, debutDuJourParis, MAX_DATES } from "../lecture/dates";

const t = (iso: string) => new Date(iso);
const execution = (id: string, debut: string, statut = "planifiee") => ({
  id,
  numero: `N-${id}`,
  statut,
  dateDebut: t(debut),
  dateFin: t(debut),
});
const seance = (id: string, debut: string, statut?: string) => ({
  ...execution(id, debut, statut),
  nomsOuverts: true,
  nbInscrits: 3,
  presence: null,
});
const prestation = (
  plus: Partial<Pick<PrestationVue, "sessions" | "missions">>,
): Parameters<typeof datesAVenir>[0][number] => ({
  cle: "projet:p",
  libelle: "Formations IA",
  sessions: [],
  missions: [],
  ...plus,
});
/** Une séance qui commence à `debut` est-elle montrée à `maintenant` ? */
const montree = (debut: string, maintenant: string, statut?: string) =>
  datesAVenir([prestation({ sessions: [seance("s", debut, statut)] })], [], t(maintenant))
    .length === 1;

describe("le jour de Paris", () => {
  it.each([
    ["hiver", "2027-01-15T08:00:00Z", "2027-01-15T22:59:59Z", "2027-01-15T23:00:00Z"],
    ["été", "2027-07-15T07:00:00Z", "2027-07-15T21:59:59Z", "2027-07-15T22:00:00Z"],
    // Jour de 23 h, puis jour de 25 h.
    ["heure d'été", "2027-03-28T07:00:00Z", "2027-03-28T21:59:59Z", "2027-03-28T22:00:00Z"],
    ["heure d'hiver", "2027-10-31T08:00:00Z", "2027-10-31T22:59:59Z", "2027-10-31T23:00:00Z"],
  ])("%s : visible jusqu'à minuit, plus après", (_, debut, derniere, minuit) => {
    expect(montree(debut, derniere)).toBe(true);
    expect(montree(debut, minuit)).toBe(false);
  });

  it("23 h 30 en temps universel, l'été, c'est déjà le lendemain à Paris", () => {
    const debut = "2027-07-15T23:30:00Z";
    expect(montree(debut, "2027-07-16T21:00:00Z")).toBe(true);
    expect(montree("2027-07-15T21:30:00Z", debut)).toBe(false);
  });

  it.each([
    ["2027-03-28T12:00:00Z", "2027-03-27T23:00:00.000Z"],
    ["2027-03-29T12:00:00Z", "2027-03-28T22:00:00.000Z"],
    ["2027-10-31T12:00:00Z", "2027-10-30T22:00:00.000Z"],
    ["2027-11-01T12:00:00Z", "2027-10-31T23:00:00.000Z"],
  ])("début du jour de %s : %s", (instant, debut) => {
    expect(debutDuJourParis(t(instant)).toISOString()).toBe(debut);
  });
});

describe("ce qui est à venir", () => {
  const MAINTENANT = "2027-02-01T09:00:00Z";

  it("une séance passée en cours reste affichée tout son jour, pas le lendemain", () => {
    expect(montree("2027-02-10T08:00:00Z", "2027-02-10T17:00:00Z", "en_cours")).toBe(true);
    expect(montree("2027-02-10T08:00:00Z", "2027-02-11T08:00:00Z", "en_cours")).toBe(false);
  });

  it("ni annulée, ni reportée, ni réalisée", () => {
    for (const statut of ["annulee", "reportee", "realisee"]) {
      expect(montree("2027-02-10T08:00:00Z", MAINTENANT, statut), statut).toBe(false);
    }
    expect(montree("2027-02-10T08:00:00Z", MAINTENANT)).toBe(true);
    const missions = [
      execution("a", "2027-02-10T08:00:00Z", "annulee"),
      execution("r", "2027-02-10T08:00:00Z", "reportee"),
    ];
    expect(datesAVenir([prestation({ missions })], [], t(MAINTENANT))).toEqual([]);
  });

  it("séances, missions et rencontres mêlées, la plus proche d'abord, sans rien de plus", () => {
    const p = prestation({
      sessions: [seance("s", "2027-02-12T08:00:00Z")],
      missions: [execution("m", "2027-02-10T08:00:00Z")],
    });
    const rencontres = [
      { id: "r", debutPrevu: t("2027-02-11T08:00:00Z") },
      { id: "passee", debutPrevu: t("2027-01-31T08:00:00Z") },
    ];
    const de = { cle: "projet:p", libelle: "Formations IA" };
    const jour = (j: string) => t(`2027-02-${j}T08:00:00Z`);
    expect(datesAVenir([p], rencontres, t(MAINTENANT))).toEqual([
      { genre: "mission", id: "m", dateDebut: jour("10"), dateFin: jour("10"), prestation: de },
      { genre: "rencontre", id: "r", dateDebut: jour("11") },
      { genre: "seance", id: "s", dateDebut: jour("12"), dateFin: jour("12"), prestation: de },
    ]);
  });

  it("cinq au plus, les plus proches", () => {
    const sessions = [9, 3, 7, 5, 4, 8, 6].map((j) => seance(`s${j}`, `2027-02-0${j}T08:00:00Z`));
    const dates = datesAVenir([prestation({ sessions })], [], t(MAINTENANT));
    expect(dates.map((d) => d.id)).toEqual(["s3", "s4", "s5", "s6", "s7"]);
    expect(dates).toHaveLength(MAX_DATES);
  });
});
