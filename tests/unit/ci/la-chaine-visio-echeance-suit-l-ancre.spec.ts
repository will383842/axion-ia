/**
 * 🔴 L'échéance « avant le 15 décembre » de la fixture visio suit l'ancre.
 *
 * Incident du 2026-12-17 (00:02 UTC) : `extraction.json` portait
 * `date_cible: "2026-12-15"` en dur. La veille du run passant après le 15
 * décembre, G4 lit « 15 décembre » comme 2027-12-15 et refuse le fait : la gate
 * rendait « faits proposés : 4 au lieu de 5 ». La date doit donc être recalculée
 * comme le fait le code testé, quel que soit le jour du run.
 */
import { describe, expect, it } from "vitest";

import { echeanceDu15Decembre } from "../../../scripts/ci/gate-d-visio-horloge";
import { recalculerDate } from "../../../src/server/visio/verification/g04-valeurs";

describe("🔴 l'échéance du 15 décembre suit l'ancre du scénario", () => {
  it.each([
    "2026-01-03T10:00:00Z",
    "2026-12-14T23:00:00Z",
    "2026-12-15T23:00:00Z",
    "2026-12-16T00:00:00Z",
    "2026-12-31T23:00:00Z",
    "2027-06-01T08:00:00Z",
  ])("ancre %s : la date de la fixture est celle que G4 recalcule", (iso) => {
    const ancre = new Date(iso);
    expect(echeanceDu15Decembre(ancre)).toBe(recalculerDate("avant le 15 décembre", ancre)?.date);
  });
});
