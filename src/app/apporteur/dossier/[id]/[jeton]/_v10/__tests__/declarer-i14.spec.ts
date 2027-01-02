// I14 : tant que l'équipe vérifie, une phrase qui rassure ; la date de fin ne change pas.
import { describe, expect, it } from "vitest";

import { texteEtatAvecResteV10, texteEtatV10 } from "../textes-v10/etats";

const terme = new Date("2027-03-02T11:00:00Z");
const jour = (d: Date) => d.toISOString().slice(0, 10);
const RECUE =
  "Reçue. Nous vérifions. Si elle est libre, elle vous est réservée jusqu'au 2027-03-02.";

describe("I14 : pendant la vérification", () => {
  it("une seule phrase, sans compte à rebours, la même date", () => {
    expect(texteEtatV10("a_l_etude", terme, jour)).toBe(RECUE);
    for (const restent of [59, 1, 0, null])
      expect(texteEtatAvecResteV10("a_l_etude", terme, restent, jour)).toBe(RECUE);
  });

  it("sans date, le libellé seul ; une réservée garde son compte à rebours", () => {
    expect(texteEtatV10("a_l_etude", null, jour)).toBe("Reçue, en vérification");
    expect(texteEtatAvecResteV10("reservee", terme, 59, jour)).toContain("Il reste 59 jours");
  });
});
