import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { estJourCivilOuvre } from "@/lib/jours-ouvres";
import { calendrierDemandes } from "@/lib/equipe/jours-ouvres-demandes";
import { PLAGE_OUVREE, ajouterMinutesOuvrees, minutesOuvreesEntre } from "@/lib/heures-ouvrees";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date invalide : ${local}`);
  return d;
};

describe("heures ouvrées : ajouterMinutesOuvrees (T-C1)", () => {
  const CAS: Array<[string, string, string]> = [
    ["2026-12-07T10:05", "lundi 10 h 05", "2026-12-07T13:05:00.000Z"],
    ["2026-12-07T17:30", "lundi 17 h 30", "2026-12-08T10:30:00.000Z"],
    ["2026-12-08T07:45", "mardi 7 h 45", "2026-12-08T12:00:00.000Z"],
    ["2026-12-07T19:00", "lundi 19 h pile", "2026-12-08T12:00:00.000Z"],
    ["2026-12-11T18:30", "vendredi 18 h 30", "2026-12-14T11:30:00.000Z"],
    ["2026-12-12T10:00", "samedi", "2026-12-14T12:00:00.000Z"],
    ["2026-12-24T17:00", "24/12 (25 férié, week-end)", "2026-12-28T10:00:00.000Z"],
    ["2027-03-26T18:00", "passage à l'heure d'été + lundi de Pâques", "2027-03-30T10:00:00.000Z"],
    ["2027-05-06T10:00", "Ascension", "2027-05-07T11:00:00.000Z"],
  ];
  for (const [recu, nom, attendu] of CAS) {
    it(`${nom} : ${recu} → ${attendu}`, () => {
      expect(ajouterMinutesOuvrees(paris(recu), 240).toISOString()).toBe(attendu);
    });
  }

  it("ajouter 0 minute dans la plage rend le même instant", () => {
    const t = paris("2026-12-07T10:05");
    expect(ajouterMinutesOuvrees(t, 0).getTime()).toBe(t.getTime());
  });

  it("9 h pile compte comme ouvert", () => {
    // 10 h à Paris = 09:00Z en hiver.
    expect(ajouterMinutesOuvrees(paris("2026-12-08T09:00"), 60).toISOString()).toBe(
      "2026-12-08T09:00:00.000Z",
    );
  });
});

describe("heures ouvrées : minutesOuvreesEntre (T-C2)", () => {
  it("lundi 18 h → mardi 10 h = 120", () => {
    expect(minutesOuvreesEntre(paris("2026-12-07T18:00"), paris("2026-12-08T10:00"))).toBe(120);
  });
  it("vendredi 18 h 30 → lundi 9 h 30 = 60", () => {
    expect(minutesOuvreesEntre(paris("2026-12-11T18:30"), paris("2026-12-14T09:30"))).toBe(60);
  });
  it("même instant = 0", () => {
    const t = paris("2026-12-07T10:00");
    expect(minutesOuvreesEntre(t, t)).toBe(0);
  });
  it("b avant a = 0", () => {
    expect(minutesOuvreesEntre(paris("2026-12-08T10:00"), paris("2026-12-07T10:00"))).toBe(0);
  });
});

describe("heures ouvrées : constantes et propriété (T-C4, T-C5)", () => {
  it("la plage est 9 h - 19 h", () => {
    expect(PLAGE_OUVREE).toEqual({ debutHeure: 9, finHeure: 19 });
  });

  it("500 instants tirés sur 2026-2028 : entre(t, t + 240) = 240", () => {
    // Générateur déterministe (LCG) : pas de hasard, le test se rejoue à l'identique.
    let s = 123456789;
    const suivant = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const debut = Date.UTC(2026, 0, 1);
    const fin = Date.UTC(2028, 11, 31);
    for (let i = 0; i < 500; i += 1) {
      const t = new Date(debut + Math.floor(suivant() * (fin - debut)));
      const apres = ajouterMinutesOuvrees(t, 240);
      expect(minutesOuvreesEntre(t, apres), t.toISOString()).toBe(240);
    }
  });

  it("une erreur de calendrier ne boucle pas : au-delà de 30 jours, exception", () => {
    expect(() => ajouterMinutesOuvrees(paris("2026-12-07T10:00"), 60 * 10 * 40)).toThrow();
  });
});

describe("heures ouvrées : calendrier facultatif", () => {
  const ENTREES: Array<[string, number]> = [
    ["2026-12-07T10:05", 240],
    ["2026-12-11T18:30", 240],
    ["2026-12-24T10:00", 240],
    ["2026-12-31T09:30", 600],
    ["2027-03-26T18:00", 240],
    ["2027-05-14T17:00", 240],
    ["2027-05-17T10:00", 60],
    ["2026-12-12T10:00", 1500],
  ];
  it("sans option, ou avec option absente, résultat identique (ajout et mesure)", () => {
    for (const [l, m] of ENTREES) {
      const d = paris(l);
      expect(ajouterMinutesOuvrees(d, m, undefined).getTime()).toBe(
        ajouterMinutesOuvrees(d, m).getTime(),
      );
      const fin = ajouterMinutesOuvrees(d, m);
      expect(minutesOuvreesEntre(d, fin, undefined)).toBe(minutesOuvreesEntre(d, fin));
    }
  });
  it("un calendrier équivalent au calendrier général donne le même résultat sur 2026 à 2030", () => {
    const general = { estJourOuvre: estJourCivilOuvre };
    for (
      let t = Date.parse("2026-01-01T06:00:00Z");
      t < Date.parse("2031-01-01T00:00:00Z");
      t += 37 * 3_600_000
    ) {
      const d = new Date(t);
      expect(ajouterMinutesOuvrees(d, 240, general).getTime()).toBe(
        ajouterMinutesOuvrees(d, 240).getTime(),
      );
    }
  });
  it("avec le calendrier des demandes : Pentecôte travaillée", () => {
    // lundi 17/05/2027 10 h + 1 h : même jour (CEST) ; le calendrier général reporte au mardi
    expect(
      ajouterMinutesOuvrees(paris("2027-05-17T10:00"), 60, calendrierDemandes).toISOString(),
    ).toBe("2027-05-17T09:00:00.000Z");
    expect(ajouterMinutesOuvrees(paris("2027-05-17T10:00"), 60).toISOString()).toBe(
      "2027-05-18T08:00:00.000Z",
    );
  });
  it("avec le calendrier des demandes : le 24/12 ferme à 12 h", () => {
    // 24/12/2026 10 h + 4 h : 2 h le 24 puis 2 h le lundi 28/12 dès 9 h → 11 h
    expect(
      ajouterMinutesOuvrees(paris("2026-12-24T10:00"), 240, calendrierDemandes).toISOString(),
    ).toBe("2026-12-28T10:00:00.000Z");
    expect(
      minutesOuvreesEntre(paris("2026-12-24T09:00"), paris("2026-12-28T11:00"), calendrierDemandes),
    ).toBe(300);
    expect(minutesOuvreesEntre(paris("2026-12-24T09:00"), paris("2026-12-28T11:00"))).toBe(
      600 + 120,
    );
  });
});
