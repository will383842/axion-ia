// Heures et durées lues par une personne : espaces insécables (jamais « 17 h » / « 51 » sur deux lignes), « dans 3 jours »
// au-delà de 36 h, « dans 2 h » sans « 00 ». Le décompte de l'îlot client suit la même règle.
import { describe, expect, it } from "vitest";

import { duree } from "../appel/IlotAppel";
import { dureeCourte, hhmm } from "../format";

const NB = "\u00a0";

describe("format : heures et durées", () => {
  it("hhmm : espaces insécables autour du « h »", () => {
    expect(hhmm(new Date("2026-12-19T16:51:00Z"))).toBe(`17${NB}h${NB}51`);
    expect(hhmm(new Date("2026-12-19T16:51:00Z"))).not.toContain(" ");
  });
  it.each([
    [0, `0${NB}min`],
    [45, `45${NB}min`],
    [59, `59${NB}min`],
    [60, `1${NB}h`],
    [120, `2${NB}h`],
    [130, `2${NB}h${NB}10`],
    [125, `2${NB}h${NB}05`],
    [36 * 60, `36${NB}h`],
    [36 * 60 + 1, `2${NB}jours`],
    [74 * 60, `3${NB}jours`],
    [5 * 1440, `5${NB}jours`],
  ])("dureeCourte(%i) = %s", (minutes, attendu) => {
    expect(dureeCourte(minutes)).toBe(attendu);
    // pas de « 00 » après les heures, aucune espace ordinaire
    expect(dureeCourte(minutes)).not.toMatch(/ /);
  });
  it("le décompte de l'îlot client donne la même chose que le serveur", () => {
    for (const m of [1, 45, 59, 60, 61, 120, 130, 719, 1440, 2159, 2160, 2161, 3000, 4440, 7200]) {
      expect(duree(m), String(m)).toBe(dureeCourte(m));
    }
  });
});
