/**
 * Tests — date de réalisation de la prestation portée par la facture.
 *
 * L'enjeu n'est pas cosmétique : une facture qui affirme une date d'exécution
 * différente de la convention et de l'émargement du même dossier est ce qu'un
 * contrôle relève en premier (art. 242 nonies A ann. II CGI).
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { periodePrestationSession } from "./periode-prestation";

describe("periodePrestationSession", () => {
  it("session d'un jour : la date seule, jamais « du X au X »", () => {
    expect(
      periodePrestationSession({
        dateDebut: new Date("2026-07-31T09:00:00Z"),
        dateFin: new Date("2026-07-31T17:00:00Z"),
      }),
    ).toBe("31/07/2026");
  });

  it("session sur plusieurs jours : la période complète", () => {
    expect(
      periodePrestationSession({
        dateDebut: new Date("2026-07-31T09:00:00Z"),
        dateFin: new Date("2026-08-02T17:00:00Z"),
      }),
    ).toBe("du 31/07/2026 au 02/08/2026");
  });

  it("facture libre (aucune session) : undefined, on n'invente pas une date", () => {
    expect(periodePrestationSession(null)).toBeUndefined();
    expect(periodePrestationSession(undefined)).toBeUndefined();
  });

  it("dates absentes ou invalides : omission, JAMAIS d'exception", () => {
    // Une mention accessoire ne doit pas pouvoir faire échouer l'émission de la
    // facture : `select` restreint, date invalide venue d'un import…
    expect(periodePrestationSession({})).toBeUndefined();
    expect(periodePrestationSession({ dateDebut: null, dateFin: null })).toBeUndefined();
    expect(
      periodePrestationSession({ dateDebut: new Date("nawak"), dateFin: new Date("nawak") }),
    ).toBeUndefined();
  });

  it("la date vient de la SESSION, jamais de l'horloge d'émission", () => {
    // Le défaut d'origine : facture émise le 01/08 pour une journée tenue le
    // 31/07 → « Date de réalisation : 01/08 ». La session fait foi.
    const session = {
      dateDebut: new Date("2026-07-31T09:00:00Z"),
      dateFin: new Date("2026-07-31T17:00:00Z"),
    };
    expect(periodePrestationSession(session)).not.toContain("01/08");
  });
});

// Une session saisie à minuit ou 1 h (heure de Paris) est la VEILLE en UTC : les conteneurs
// tournent en UTC, la pièce doit porter le jour de Paris.
describe("periodePrestationSession : jour de Paris, processus en UTC (REFONTE-520)", () => {
  const avant = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "UTC";
  });
  afterAll(() => {
    if (avant === undefined) delete process.env["TZ"];
    else process.env["TZ"] = avant;
  });

  it.each([
    ["hiver, 23 h 30 UTC", "2027-01-14T23:30:00Z", "15/01/2027"],
    ["été, 23 h 30 UTC", "2027-07-14T23:30:00Z", "15/07/2027"],
    ["hiver, minuit à Paris", "2027-01-14T23:00:00Z", "15/01/2027"],
    ["été, minuit à Paris", "2027-07-14T22:00:00Z", "15/07/2027"],
    ["passage d'année", "2026-12-31T23:30:00Z", "01/01/2027"],
  ])("%s", (_nom, instant, attendu) => {
    const d = new Date(instant);
    expect(periodePrestationSession({ dateDebut: d, dateFin: d })).toBe(attendu);
  });

  it("période sur deux jours", () => {
    expect(
      periodePrestationSession({
        dateDebut: new Date("2027-07-14T22:00:00Z"),
        dateFin: new Date("2027-07-15T22:00:00Z"),
      }),
    ).toBe("du 15/07/2027 au 16/07/2027");
  });
});
