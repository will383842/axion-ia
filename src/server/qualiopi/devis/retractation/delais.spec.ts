/** Règles de délai des devis : dates en jours de Paris (REFONTE-465). */
import { describe, expect, it } from "vitest";

import { calculerDelais, refusPaiementAvantDelai } from "./delais";

function delais(signature: string) {
  const r = calculerDelais(new Date(signature));
  if (!r.ok) throw new Error(r.message);
  return r;
}

describe("calculerDelais", () => {
  it("argent possible à J+8 0 h, renonciation jusqu'à J+14 minuit (Paris)", () => {
    const d = delais("2027-03-02T10:00:00Z"); // mardi
    expect(d.jourContrat).toBe("2027-03-02");
    expect(d.argentPossibleLe).toBe("2027-03-10");
    expect(d.argentPossibleInstant.toISOString()).toBe("2027-03-09T23:00:00.000Z");
    expect(d.renonciationJusquAu).toBe("2027-03-16");
    expect(d.renonciationFinInstant.toISOString()).toBe("2027-03-16T23:00:00.000Z");
  });

  it("signature à 23 h 30 à Paris : le jour de Paris compte, pas le jour UTC", () => {
    expect(delais("2027-06-01T21:30:00Z").jourContrat).toBe("2027-06-01");
    expect(delais("2027-06-01T22:30:00Z").jourContrat).toBe("2027-06-02");
    expect(delais("2027-01-05T23:30:00+01:00").jourContrat).toBe("2027-01-05");
  });

  it("passage à l'heure d'été (28/03/2027) : 0 h de Paris reste 0 h de Paris", () => {
    const d = delais("2027-03-25T22:30:00Z"); // 23 h 30 à Paris
    expect(d.jourContrat).toBe("2027-03-25");
    expect(d.argentPossibleInstant.toISOString()).toBe("2027-04-01T22:00:00.000Z");
  });

  it("passage à l'heure d'hiver (31/10/2027)", () => {
    const d = delais("2027-10-28T21:30:00Z"); // 23 h 30 à Paris
    expect(d.jourContrat).toBe("2027-10-28");
    expect(d.argentPossibleInstant.toISOString()).toBe("2027-11-04T23:00:00.000Z");
  });

  it.each([
    ["samedi", "2027-03-06T10:00:00Z", "2027-03-22"],
    ["dimanche", "2027-03-07T10:00:00Z", "2027-03-22"],
    ["1er janvier 2027 (vendredi)", "2026-12-18T10:00:00Z", "2027-01-04"],
    ["lundi de Pâques (29/03/2027)", "2027-03-15T10:00:00Z", "2027-03-30"],
    ["Ascension (06/05/2027)", "2027-04-22T10:00:00Z", "2027-05-07"],
    ["jour ouvrable : pas de report", "2027-03-01T10:00:00Z", "2027-03-15"],
  ])("J+14 tombe un %s", (_nom, signature, attendu) => {
    expect(delais(signature).renonciationJusquAu).toBe(attendu);
  });

  it.each([
    ["samedi", "2027-03-06T10:00:00Z", "2027-03-22T23:00:00.000Z"],
    ["dimanche", "2027-03-07T10:00:00Z", "2027-03-22T23:00:00.000Z"],
    ["jour férié (lundi de Pâques)", "2027-03-15T10:00:00Z", "2027-03-30T22:00:00.000Z"],
  ])("report depuis un %s : la fin du délai suit", (_nom, signature, attendu) => {
    expect(delais(signature).renonciationFinInstant.toISOString()).toBe(attendu);
  });

  it.each([
    ["9999-12-31", "9999-12-31T10:00:00Z"],
    ["9999-12-20", "9999-12-20T10:00:00Z"],
    ["Date maximale", new Date(8.64e15)],
    ["Date minimale", new Date(-8.64e15)],
    ["1999", "1999-12-31T23:59:59Z"],
    ["2101", new Date("2101-01-01T00:00:00Z")],
  ])(
    "année hors bornes (%s) : date illisible, sans exception",
    (_nom, valeur) => {
      const refus = { ok: false, motif: "date_illisible" };
      expect(calculerDelais(valeur)).toMatchObject(refus);
      expect(refusPaiementAvantDelai(valeur, new Date("2030-01-01T00:00:00Z"))).toMatchObject(
        refus,
      );
      expect(
        refusPaiementAvantDelai(new Date("2027-03-02T10:00:00Z"), new Date(valeur)),
      ).toMatchObject(refus);
    },
    5_000,
  );

  it.each(["2000-01-01T00:00:00Z", "2100-12-31T23:59:59Z"])("borne %s : acceptée", (valeur) => {
    expect(calculerDelais(valeur)).toMatchObject({ ok: true });
  });

  it("le report ne touche pas la date de paiement", () => {
    expect(delais("2026-12-18T10:00:00Z").argentPossibleLe).toBe("2026-12-26");
  });

  it("accepte un instant ISO avec fuseau", () => {
    expect(calculerDelais("2027-03-02T10:00:00.000Z")).toMatchObject({ ok: true });
  });

  it.each([
    ["absente", undefined],
    ["nulle", null],
    ["vide", ""],
    ["texte libre", "hier"],
    ["jour sans heure", "2027-03-02"],
    ["sans fuseau", "2027-03-02T10:00:00"],
    ["jour inexistant", "2027-02-30T10:00:00Z"],
    ["Date invalide", new Date("x")],
    ["nombre", 0],
  ])("date %s : refus explicite, aucune exception", (_nom, valeur) => {
    expect(calculerDelais(valeur)).toMatchObject({ ok: false, motif: "date_illisible" });
    expect(refusPaiementAvantDelai(valeur, new Date("2030-01-01T00:00:00Z"))).toMatchObject({
      motif: "date_illisible",
    });
  });
});

describe("refusPaiementAvantDelai", () => {
  const signature = new Date("2027-03-02T10:00:00Z");

  it("J+7 à 23 h 59 : refusé, avec la date possible", () => {
    expect(refusPaiementAvantDelai(signature, new Date("2027-03-09T22:59:59Z"))).toMatchObject({
      motif: "delai_en_cours",
      possibleLe: "2027-03-10",
      message: expect.stringContaining("10/03/2027"),
    });
  });

  it("J+8 à 0 h : accepté (null)", () => {
    expect(refusPaiementAvantDelai(signature, new Date("2027-03-09T23:00:00Z"))).toBeNull();
  });

  it("instant présent illisible : refus", () => {
    expect(refusPaiementAvantDelai(signature, new Date("x"))).toMatchObject({
      motif: "date_illisible",
    });
  });
});
