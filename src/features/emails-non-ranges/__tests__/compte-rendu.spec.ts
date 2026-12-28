// Compte rendu du relevé : lecture tolérante, exclusions des 30 derniers jours.
import { describe, expect, it } from "vitest";

import {
  ajouterExclusions,
  compteRenduVide,
  exclusionsTrenteJours,
  jourDeParis,
  lireCompteRendu,
  releveEnRetard,
} from "../compte-rendu";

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

  it("en retard : jamais passé, ou dernier passage de plus d'une heure", () => {
    const passe = (le: string) => ({
      ...compteRenduVide(),
      reception: {
        passeLe: le,
        curseur: le,
        complet: true,
        plafond: false,
        bloque: false,
        illisibles: 0,
        enAttente: 0,
      },
    });
    expect(releveEnRetard(compteRenduVide(), "reception", MAINTENANT)).toBe(true);
    expect(releveEnRetard(passe("2026-12-28T09:30:00Z"), "reception", MAINTENANT)).toBe(false);
    expect(releveEnRetard(passe("2026-12-28T08:59:00Z"), "reception", MAINTENANT)).toBe(true);
  });

  it("le jour est celui de Paris", () => {
    expect(jourDeParis(new Date("2026-12-06T23:30:00Z"))).toBe("2026-12-07");
  });
});
