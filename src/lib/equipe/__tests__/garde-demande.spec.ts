import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import {
  CRENEAU_PEU_IMPORTE,
  DEBUT_FENETRE,
  FIN_FENETRE,
  LIMITE_LENDEMAIN,
  LIMITE_MEME_JOUR,
  RAPPEL_AVANT_MIN,
  creneauxClient,
  finSecondEssai,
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
      RAPPEL_AVANT_MIN,
    ]).toEqual([9, 16, 18, 11, 60]);
  });
});

describe("heureLimiteGarde", () => {
  const CAS: Array<[string, string, string]> = [
    ["mer 10:00 → mer 18:00 (CET)", "2026-12-16T10:00", "2026-12-16T17:00:00.000Z"],
    ["16:00 pile → jeu 11:00 (Q1, 16 h exclu)", "2026-12-16T16:00", "2026-12-17T10:00:00.000Z"],
    ["15:59:59 → mer 18:00", "2026-12-16T15:59", "2026-12-16T17:00:00.000Z"],
    ["09:00 pile → mer 18:00", "2026-12-16T09:00", "2026-12-16T17:00:00.000Z"],
    ["08:59 → mer 11:00 le jour même", "2026-12-16T08:59", "2026-12-16T10:00:00.000Z"],
    ["mer 16:30 → jeu 11:00", "2026-12-16T16:30", "2026-12-17T10:00:00.000Z"],
    ["jeu 02:00 → jeu 11:00", "2026-12-17T02:00", "2026-12-17T10:00:00.000Z"],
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
    // 07:59:59.999Z = 08:59:59.999 à Paris
    expect(heureLimiteGarde(utc("2026-12-16T07:59:59.999Z")).toISOString()).toBe(
      "2026-12-16T10:00:00.000Z",
    );
    expect(heureLimiteGarde(utc("2026-12-16T08:00:00.000Z")).toISOString()).toBe(
      "2026-12-16T17:00:00.000Z",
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
    const l = heureLimiteGarde(paris("2026-12-24T08:00")); // 24/12 11:00
    expect(promesseClient(l, ["2026-12-24"]).toISOString()).toBe("2026-12-24T11:00:00.000Z");
  });
});

describe("creneauxClient", () => {
  it("matin et après-midi des 2 jours ouvrés suivants, plus « peu importe »", () => {
    const codes = creneauxClient(paris("2026-12-16T10:00")).map((c) => c.code);
    expect(codes).toEqual([
      "2026-12-17_matin",
      "2026-12-17_apres_midi",
      "2026-12-18_matin",
      "2026-12-18_apres_midi",
      CRENEAU_PEU_IMPORTE,
    ]);
  });
  it("saute week-end et fériés", () => {
    const codes = creneauxClient(paris("2026-12-24T10:00")).map((c) => c.code);
    expect(codes.slice(0, 4)).toEqual([
      "2026-12-28_matin",
      "2026-12-28_apres_midi",
      "2026-12-29_matin",
      "2026-12-29_apres_midi",
    ]);
  });
  it("un clic le samedi commence le lundi", () => {
    expect(creneauxClient(paris("2026-12-19T10:00"))[0]?.code).toBe("2026-12-21_matin");
  });
});

describe("finSecondEssai", () => {
  const clic = paris("2026-12-16T17:30");
  it("matin → 12:00 du jour choisi", () => {
    expect(finSecondEssai(clic, "2026-12-17_matin").toISOString()).toBe("2026-12-17T11:00:00.000Z");
  });
  it("après-midi → 18:00 du jour choisi", () => {
    expect(finSecondEssai(clic, "2026-12-18_apres_midi").toISOString()).toBe(
      "2026-12-18T17:00:00.000Z",
    );
  });
  it("peu importe, absent ou code non proposé → 18:00 du jour ouvré suivant le clic", () => {
    for (const c of [
      CRENEAU_PEU_IMPORTE,
      null,
      undefined,
      "",
      "2026-12-30_matin",
      "n'importe quoi",
    ]) {
      expect(finSecondEssai(clic, c).toISOString()).toBe("2026-12-17T17:00:00.000Z");
    }
  });
  it("clic le vendredi → lundi 18:00 ; heure d'été exacte", () => {
    expect(finSecondEssai(paris("2027-03-26T10:00"), null).toISOString()).toBe(
      "2027-03-30T16:00:00.000Z",
    );
    expect(finSecondEssai(paris("2027-03-26T10:00"), "2027-03-30_matin").toISOString()).toBe(
      "2027-03-30T10:00:00.000Z",
    );
  });
});
