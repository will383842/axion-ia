// Finitions de la console : jour d'envoi d'une annonce (R3), bandeau des relevés (A5) et somme virée
// dans l'e-mail du relevé (A2).
import { describe, expect, it } from "vitest";

import { PATTERN_RESEAU_QUOTIDIEN } from "@/server/queue/queues";

import {
  HEURE_UTC_PASSAGE_ANNONCE,
  jourEnvoiAnnonce,
  libelleEtatAnnonce,
} from "../etat-annonce-console";
import { titreAnomalies } from "../releve-mensuel/statistiques";

const c = { debutLe: "2027-01-01", finLe: "2027-01-31", annonceDecideeAt: new Date("2026-12-29") };

describe("jour d'envoi d'une annonce", () => {
  it("l'heure du passage est celle de la file", () => {
    expect(PATTERN_RESEAU_QUOTIDIEN).toBe(`0 ${HEURE_UTC_PASSAGE_ANNONCE} * * *`);
  });

  it("décidée avant le passage : le jour même ; après : le lendemain", () => {
    const avant = new Date("2026-12-29T06:59:00Z");
    const apres = new Date("2026-12-29T07:00:00Z");
    expect(jourEnvoiAnnonce({ ...c, annonceDecideeAt: avant }, avant)).toBe("2026-12-29");
    expect(jourEnvoiAnnonce({ ...c, annonceDecideeAt: apres }, apres)).toBe("2026-12-30");
  });

  it("jamais avant le jour d'annonce", () => {
    const tot = new Date("2026-12-01T10:00:00Z");
    expect(jourEnvoiAnnonce({ ...c, annonceDecideeAt: tot }, tot)).toBe("2026-12-20");
  });

  it("la ligne d'état dit le même jour", () => {
    const apres = new Date("2026-12-29T10:00:00Z");
    expect(
      libelleEtatAnnonce({ ...c, annonceDecideeAt: apres, annonceDecision: "a_envoyer" }, 0, apres),
    ).toBe("Annonce prévue le 30/12/2026.");
  });
});

describe("bandeau des relevés", () => {
  const manque = { code: "completude" as const, detail: "x" };
  const faute = { code: "pdf_absent" as const, detail: "y" };

  it("un relevé pas encore préparé n'est pas une anomalie", () => {
    expect(titreAnomalies([manque, manque])).toBe("2 à préparer avant tout envoi");
    expect(titreAnomalies([faute])).toBe("1 anomalie(s) à corriger avant tout envoi");
    expect(titreAnomalies([manque, faute])).toBe(
      "1 à préparer et 1 anomalie(s) à corriger avant tout envoi",
    );
  });
});
