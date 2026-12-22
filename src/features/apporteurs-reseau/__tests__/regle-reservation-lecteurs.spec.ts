// Lot 5a : `presentation_reservation.regle` (VarChar(20), sans énumération) peut valoir « reservation ».
// Les lecteurs acceptent les DEUX valeurs ; le lot 5b l'écrit, interrupteur allumé seulement.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  REGLE_RESERVATION,
  REGLES_AVEC_RENDEZ_VOUS,
  regleAvecRendezVous,
} from "../reservation-presentation";

const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("lecteurs de presentation_reservation.regle", () => {
  it("les deux valeurs sont reconnues, aucune autre", () => {
    expect(REGLE_RESERVATION).toBe("reservation");
    expect([...REGLES_AVEC_RENDEZ_VOUS]).toEqual(["rendez_vous", "reservation"]);
    expect(regleAvecRendezVous("rendez_vous")).toBe(true);
    expect(regleAvecRendezVous("reservation")).toBe(true);
    for (const v of [null, undefined, "", "silence", "RENDEZ_VOUS"])
      expect(regleAvecRendezVous(v as string | null | undefined), String(v)).toBe(false);
  });

  it("passage quotidien, rapprochement et validation ne filtrent plus sur « rendez_vous » seul", () => {
    for (const f of [
      "passage-quotidien.ts",
      "rapprochement-rendez-vous.ts",
      "reservation-presentation.ts",
      "validation-rendez-vous.ts",
    ]) {
      const src = lire(f);
      expect(src, f).not.toMatch(/regle:\s*"rendez_vous"/);
      expect(src, f).not.toMatch(/regle\s*!==\s*"rendez_vous"/);
      expect(src, f).toMatch(/REGLES_AVEC_RENDEZ_VOUS|regleAvecRendezVous/);
    }
  });

  it("lot 5b : seule la règle choisie par regleDe (interrupteur 5b) fait écrire « reservation »", () => {
    const src = lire("reservation-presentation.ts");
    expect(src).toMatch(/regle: typeof REGLE_RENDEZ_VOUS[^\n]*= REGLE_RENDEZ_VOUS/);
    const pres = lire("presentations.ts");
    expect(pres).toMatch(/reservationSuffit: reservationSuffitActive\(\)/);
  });
});
