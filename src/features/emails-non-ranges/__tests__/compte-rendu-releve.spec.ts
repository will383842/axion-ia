// Compte rendu du relevé : lecture tolérante, exclusions des 30 derniers jours.
import { describe, expect, it } from "vitest";

import {
  ajouterExclusions,
  compteRenduVide,
  exclusionsTrenteJours,
  jourDeParis,
  lireCompteRendu,
  pourLEcran,
} from "../compte-rendu-releve";

const MAINTENANT = new Date("2026-12-28T10:00:00Z");

describe("compte rendu", () => {
  it.each([null, undefined, 3, "x", [], { reception: 4, exclusions: "non" }])(
    "une valeur illisible (%o) rend un compte rendu vide",
    (v) => expect(lireCompteRendu(v)).toEqual(compteRenduVide()),
  );

  it("fait l'aller-retour par JSON et ignore une raison inconnue", () => {
    const cr = ajouterExclusions(
      compteRenduVide(),
      "reception",
      { "2026-12-27": { robot: 2, newsletter: 1 } },
      MAINTENANT,
    );
    expect(lireCompteRendu(JSON.parse(JSON.stringify(cr)))).toEqual(cr);
    const pollue = JSON.parse(JSON.stringify(cr));
    pollue.exclusions["2026-12-27"].reception.piege = 9;
    expect(lireCompteRendu(pollue)).toEqual(cr);
  });

  it("additionne par raison et dossier ; oublie ce qui a plus de 30 jours", () => {
    let cr = compteRenduVide();
    cr = ajouterExclusions(cr, "reception", { "2026-12-27": { robot: 2 } }, MAINTENANT);
    cr = ajouterExclusions(
      cr,
      "reception",
      { "2026-12-27": { robot: 1 }, "2026-11-01": { robot: 50 } },
      MAINTENANT,
    );
    cr = ajouterExclusions(cr, "spam", { "2026-12-28": { "spam-autre": 7 } }, MAINTENANT);
    expect(exclusionsTrenteJours(cr, "reception", MAINTENANT)).toEqual({ robot: 3 });
    expect(exclusionsTrenteJours(cr, "spam", MAINTENANT)).toEqual({ "spam-autre": 7 });
    expect(Object.keys(cr.exclusions)).not.toContain("2026-11-01");
    const plusTard = new Date("2027-02-15T10:00:00Z");
    expect(exclusionsTrenteJours(cr, "reception", plusTard)).toEqual({});
  });

  it("rend à l'écran les champs qu'il lit", () => {
    const etat = {
      passeLe: "2026-12-28T09:30:00.000Z",
      curseur: "2026-12-28T08:45:00.000Z",
      complet: true,
      plafond: false,
      bloque: false,
      illisibles: 0,
      enAttente: 0,
    };
    let cr = ajouterExclusions(
      { ...compteRenduVide(), reception: etat, spam: { ...etat, complet: false } },
      "reception",
      { "2026-12-27": { robot: 2 } },
      MAINTENANT,
    );
    cr = ajouterExclusions(cr, "spam", { "2026-12-27": { "spam-autre": 7, robot: 1 } }, MAINTENANT);
    expect(pourLEcran(cr, MAINTENANT)).toEqual({
      termineLe: etat.passeLe,
      curseurBloque: false,
      spamIncomplet: true,
      exclus30Jours: { robot: 2 },
      spamNonGarde30Jours: 8,
    });
    // Réception jamais lue : pas de date inventée à partir du Spam.
    expect(pourLEcran({ ...cr, reception: null }, MAINTENANT)).not.toHaveProperty("termineLe");
  });

  it("le jour est celui de Paris", () => {
    expect(jourDeParis(new Date("2026-12-06T23:30:00Z"))).toBe("2026-12-07");
  });
});
