import { describe, expect, it } from "vitest";

import { messageOptionAutreEnCours } from "../attribution-appel";

// 2026-12-19 à 10 h (heure de Paris).
const MAINTENANT = new Date("2026-12-19T09:00:00.000Z");

describe("refus pendant l'option d'un autre apporteur", () => {
  it("le jour même : la date et l'heure limite sont dites", () => {
    const fin = new Date("2026-12-19T17:00:00.000Z");
    expect(messageOptionAutreEnCours(fin, MAINTENANT)).toBe(
      "Un autre apporteur suit cette demande jusqu'au samedi 19 décembre à 18 h.",
    );
  });

  it("un autre jour, avec des minutes", () => {
    const fin = new Date("2026-12-20T07:30:00.000Z");
    expect(messageOptionAutreEnCours(fin, MAINTENANT)).toBe(
      "Un autre apporteur suit cette demande jusqu'au dimanche 20 décembre à 8 h 30.",
    );
  });

  it("l'année suivante : l'année est dite", () => {
    const fin = new Date("2027-01-04T08:00:00.000Z");
    expect(messageOptionAutreEnCours(fin, MAINTENANT)).toBe(
      "Un autre apporteur suit cette demande jusqu'au lundi 4 janvier 2027 à 9 h.",
    );
  });

  it("ne nomme jamais l'autre apporteur et ne propose aucune confirmation", () => {
    const t = messageOptionAutreEnCours(new Date("2026-12-19T17:00:00.000Z"), MAINTENANT);
    expect(t).not.toMatch(/Attribuer|confirm|quand même|priorité/i);
  });
});
