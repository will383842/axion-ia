import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { ajouterJoursOuvres, joursFeriesFrance } from "@/lib/jours-ouvres";
import {
  DEBUT_FENETRE,
  FIN_FENETRE,
  LIMITE_AVANT_FENETRE,
  LIMITE_LENDEMAIN,
  LIMITE_MEME_JOUR,
  RAPPEL_AVANT_MIN,
  heureLimiteGarde,
  heureRappelAvant,
  promesseClient,
} from "@/lib/equipe/garde-demande";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date invalide : ${local}`);
  return d;
};
const utc = (iso: string): Date => new Date(iso);
const limite = (local: string): string => heureLimiteGarde(paris(local)).toISOString();

describe("garde : constantes figées (décision de Will)", () => {
  it("ne bougent pas", () => {
    expect([
      DEBUT_FENETRE,
      FIN_FENETRE,
      LIMITE_MEME_JOUR,
      LIMITE_LENDEMAIN,
      LIMITE_AVANT_FENETRE,
      RAPPEL_AVANT_MIN,
    ]).toEqual([9, 16, 18, 11, 11, 60]);
  });
});

describe("heureLimiteGarde", () => {
  const CAS: Array<[string, string, string]> = [
    ["mer 10:00 → mer 18:00 (CET)", "2026-12-16T10:00", "2026-12-16T17:00:00.000Z"],
    ["16:00 pile → jeu 11:00 (Q1, 16 h exclu)", "2026-12-16T16:00", "2026-12-17T10:00:00.000Z"],
    ["15:59:59 → mer 18:00", "2026-12-16T15:59", "2026-12-16T17:00:00.000Z"],
    ["09:00 pile → mer 18:00", "2026-12-16T09:00", "2026-12-16T17:00:00.000Z"],
    ["08:59 ouvré → mer 11:00 le jour même", "2026-12-16T08:59", "2026-12-16T10:00:00.000Z"],
    ["lun 08:59 → lun 11:00", "2026-12-14T08:59", "2026-12-14T10:00:00.000Z"],
    ["mar 00:00 → mar 11:00", "2026-12-15T00:00", "2026-12-15T10:00:00.000Z"],
    ["sam 08:00 → lun 11:00", "2026-12-19T08:00", "2026-12-21T10:00:00.000Z"],
    ["ven 16:30 → lun 11:00", "2026-12-18T16:30", "2026-12-21T10:00:00.000Z"],
    ["férié ven 25/12 08:00 → lun 28/12 11:00", "2026-12-25T08:00", "2026-12-28T10:00:00.000Z"],
    [
      "samedi 02/01/2027 08:00 (lendemain de férié, week-end) → lun 04/01 11:00 CET",
      "2027-01-02T08:00",
      "2027-01-04T10:00:00.000Z",
    ],
    // jour du passage à l'heure d'été (dim 28/03/2027, non ouvré) ; lundi de Pâques férié
    ["dim 28/03/2027 08:30 → mar 30/03 11:00 CEST", "2027-03-28T08:30", "2027-03-30T09:00:00.000Z"],
    // jour du passage à l'heure d'hiver (dim 31/10/2027) ; lundi 01/11 férié
    ["dim 31/10/2027 08:30 → mar 02/11 11:00 CET", "2027-10-31T08:30", "2027-11-02T10:00:00.000Z"],
    ["sam 27/03/2027 08:30 → mar 30/03 11:00 CEST", "2027-03-27T08:30", "2027-03-30T09:00:00.000Z"],
    ["ven 26/03/2027 08:30 (CET) → 11:00 CET", "2027-03-26T08:30", "2027-03-26T10:00:00.000Z"],
    ["mar 30/03/2027 08:30 (CEST) → 11:00 CEST", "2027-03-30T08:30", "2027-03-30T09:00:00.000Z"],
    ["lun 25/10/2027 08:30 (CEST) → 11:00 CEST", "2027-10-25T08:30", "2027-10-25T09:00:00.000Z"],
    ["mar 02/11/2027 08:30 (CET) → 11:00 CET", "2027-11-02T08:30", "2027-11-02T10:00:00.000Z"],
    ["mer 16:30 → jeu 11:00", "2026-12-16T16:30", "2026-12-17T10:00:00.000Z"],
    ["jeu 02:00 → jeu 11:00 (même jour)", "2026-12-17T02:00", "2026-12-17T10:00:00.000Z"],
    ["ven 20:00 → lun 21/12 11:00", "2026-12-18T20:00", "2026-12-21T10:00:00.000Z"],
    ["samedi → lun 11:00", "2026-12-19T11:00", "2026-12-21T10:00:00.000Z"],
    ["dimanche → lun 11:00", "2026-12-20T14:00", "2026-12-21T10:00:00.000Z"],
    [
      "jeu 24/12 16:30 (25/12 férié) → lun 28/12 11:00",
      "2026-12-24T16:30",
      "2026-12-28T10:00:00.000Z",
    ],
    ["jeu 24/12 10:00 → 18:00", "2026-12-24T10:00", "2026-12-24T17:00:00.000Z"],
    ["ven 25/12 férié 10:00 → lun 28/12 11:00", "2026-12-25T10:00", "2026-12-28T10:00:00.000Z"],
    ["jeu 31/12 15:00 → 18:00", "2026-12-31T15:00", "2026-12-31T17:00:00.000Z"],
    [
      "jeu 31/12 17:00 (01/01 férié) → lun 04/01 11:00",
      "2026-12-31T17:00",
      "2027-01-04T10:00:00.000Z",
    ],
    [
      "ven 01/01/2027 férié 10:00 → lun 04/01 11:00",
      "2027-01-01T10:00",
      "2027-01-04T10:00:00.000Z",
    ],
    // passage à l'heure d'été le dim 28/03/2027 ; lundi de Pâques 29/03/2027
    [
      "ven 26/03/2027 17:00 → mar 30/03 11:00 CEST = 09:00Z",
      "2027-03-26T17:00",
      "2027-03-30T09:00:00.000Z",
    ],
    // heure d'hiver le dim 31/10/2027 ; lundi 01/11 férié (Toussaint)
    [
      "ven 29/10/2027 17:00 → mar 02/11 11:00 CET = 10:00Z",
      "2027-10-29T17:00",
      "2027-11-02T10:00:00.000Z",
    ],
    // Ascension jeu 06/05/2027
    [
      "Ascension jeu 06/05/2027 10:00 → ven 07/05 11:00 CEST",
      "2027-05-06T10:00",
      "2027-05-07T09:00:00.000Z",
    ],
    [
      "jour ouvré d'été 10:00 → 18:00 CEST = 16:00Z",
      "2027-06-15T10:00",
      "2027-06-15T16:00:00.000Z",
    ],
    // lendemain de férié OUVRÉ avant 9 h (Ascension jeu 06/05/2027) → même jour 11:00
    [
      "ven 07/05/2027 08:30 (lendemain d'Ascension) → 11:00 CEST",
      "2027-05-07T08:30",
      "2027-05-07T09:00:00.000Z",
    ],
    // veille de férié ouvrée avant 9 h (25/12/2026 férié) : jamais reportée au lundi
    [
      "jeu 24/12/2026 08:30 (veille de férié) → jeu 24/12 11:00",
      "2026-12-24T08:30",
      "2026-12-24T10:00:00.000Z",
    ],
    [
      "ven 18/12/2026 08:30 → ven 18/12 11:00 (jamais lundi)",
      "2026-12-18T08:30",
      "2026-12-18T10:00:00.000Z",
    ],
    // passages d'heure 2026 : dimanches 29/03 et 25/10, lundis ouvrés suivants
    [
      "dim 29/03/2026 → lun 30/03 08:30 CEST → 11:00 CEST = 09:00Z",
      "2026-03-30T08:30",
      "2026-03-30T09:00:00.000Z",
    ],
    [
      "dim 25/10/2026 → lun 26/10 08:30 CET → 11:00 CET = 10:00Z",
      "2026-10-26T08:30",
      "2026-10-26T10:00:00.000Z",
    ],
    // été (CEST) : bornes de 9 h exactes, en instants UTC
    [
      "2027-06-15 08:59:59.999 CEST → 11:00 CEST = 09:00Z",
      "2027-06-15T08:59",
      "2027-06-15T09:00:00.000Z",
    ],
  ];
  it.each(CAS)("%s", (_nom, local, attendu) => {
    expect(limite(local)).toBe(attendu);
  });

  it("travaille sur l'instant UTC, pas sur l'heure du serveur", () => {
    // 14:59:59.999Z = 15:59:59.999 à Paris l'hiver : encore dans la fenêtre
    expect(heureLimiteGarde(utc("2026-12-16T14:59:59.999Z")).toISOString()).toBe(
      "2026-12-16T17:00:00.000Z",
    );
    expect(heureLimiteGarde(utc("2026-12-16T15:00:00.000Z")).toISOString()).toBe(
      "2026-12-17T10:00:00.000Z",
    );
    // 07:59:59.999Z = 08:59:59.999 à Paris : avant 9 h → 11 h le jour même
    expect(heureLimiteGarde(utc("2026-12-16T07:59:59.999Z")).toISOString()).toBe(
      "2026-12-16T10:00:00.000Z",
    );
    expect(heureLimiteGarde(utc("2026-12-16T08:00:00.000Z")).toISOString()).toBe(
      "2026-12-16T17:00:00.000Z",
    );
  });

  it("été : instants UTC explicites autour de 9 h CEST", () => {
    expect(heureLimiteGarde(utc("2027-06-15T06:59:59.999Z")).toISOString()).toBe(
      "2027-06-15T09:00:00.000Z",
    );
    expect(heureLimiteGarde(utc("2027-06-15T07:00:00.000Z")).toISOString()).toBe(
      "2027-06-15T16:00:00.000Z",
    );
  });

  const FERIES = [...joursFeriesFrance(2026), ...joursFeriesFrance(2027)].flatMap((j) => [
    [j, "08:30"],
    [j, "17:00"],
  ]);
  it.each(FERIES)("férié %s à %s → jour ouvré suivant 11:00", (jour, heure) => {
    const suivant = ajouterJoursOuvres(jour, 1);
    expect(heureLimiteGarde(paris(`${jour}T${heure}`)).toISOString()).toBe(
      paris(`${suivant}T11:00`).toISOString(),
    );
  });

  it("refuse une date invalide", () => {
    expect(() => heureLimiteGarde(new Date("x"))).toThrow();
  });
});

describe("heureRappelAvant", () => {
  it("limite − 60 min, heure murale", () => {
    expect(heureRappelAvant(utc("2026-12-16T17:00:00.000Z")).toISOString()).toBe(
      "2026-12-16T16:00:00.000Z",
    );
    expect(heureRappelAvant(utc("2026-12-17T10:00:00.000Z")).toISOString()).toBe(
      "2026-12-17T09:00:00.000Z",
    );
    expect(heureRappelAvant(utc("2027-03-30T09:00:00.000Z")).toISOString()).toBe(
      "2027-03-30T08:00:00.000Z",
    );
  });
  it("tombe toujours après la réception (écart ≥ 2 h)", () => {
    for (const l of [
      "2026-12-16T08:59",
      "2026-12-16T09:00",
      "2026-12-16T15:59",
      "2026-12-16T16:00",
    ]) {
      const recue = paris(l);
      expect(heureRappelAvant(heureLimiteGarde(recue)).getTime()).toBeGreaterThan(recue.getTime());
    }
  });
});

describe("promesseClient", () => {
  it("limite + 60 min", () => {
    expect(promesseClient(utc("2026-12-16T17:00:00.000Z")).toISOString()).toBe(
      "2026-12-16T18:00:00.000Z",
    );
    expect(promesseClient(utc("2026-12-17T10:00:00.000Z"), ["2026-12-24"]).toISOString()).toBe(
      "2026-12-17T11:00:00.000Z",
    );
  });
  it("24/12 listé fermé : limite 18:00 → lun 28/12 12:00 (CET = 11:00Z)", () => {
    const l = heureLimiteGarde(paris("2026-12-24T10:00"));
    expect(promesseClient(l, ["2026-12-24"]).toISOString()).toBe("2026-12-28T11:00:00.000Z");
  });
  it("24/12 non listé : limite + 60 min", () => {
    const l = heureLimiteGarde(paris("2026-12-24T10:00"));
    expect(promesseClient(l, []).toISOString()).toBe("2026-12-24T18:00:00.000Z");
    expect(promesseClient(l).toISOString()).toBe("2026-12-24T18:00:00.000Z");
  });
  it("31/12 listé fermé : → lun 04/01/2027 12:00 (01/01 férié)", () => {
    const l = heureLimiteGarde(paris("2026-12-31T15:00"));
    expect(promesseClient(l, ["2026-12-24", "2026-12-31"]).toISOString()).toBe(
      "2027-01-04T11:00:00.000Z",
    );
  });
  it("limite du matin un jour fermé l'après-midi : pas de report", () => {
    const l = heureLimiteGarde(paris("2026-12-23T16:30")); // 24/12 11:00
    expect(promesseClient(l, ["2026-12-24"]).toISOString()).toBe("2026-12-24T11:00:00.000Z");
  });
});
