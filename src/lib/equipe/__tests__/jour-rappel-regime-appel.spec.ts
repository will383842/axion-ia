// @vitest-environment node

/**
 * [D10] Le jour annoncé au public sous le régime « garde + appel » se calcule avec les fonctions de
 * `garde-demande.ts` : jamais plus tôt que ce qui est tenu ; au-delà de 18 h, un week-end ou un jour férié,
 * jour ouvré suivant.
 */
import { describe, expect, it } from "vitest";
import { heureLimiteGarde, promesseClient } from "../garde-demande";
import { jourRappelEmail } from "../jour-rappel";
import { instantRappelRegimeAppel } from "@/server/contact/jour-rappel-regime-appel";

const paris = (j: number, h: number, m = 0) => new Date(Date.UTC(2026, 11, j, h - 1, m)); // décembre : UTC+1

function jourPromis(recue: Date): string {
  return jourRappelEmail(instantRappelRegimeAppel(promesseClient(heureLimiteGarde(recue))));
}

describe("jour promis sous le régime garde + appel", () => {
  it("lundi 21/12 15 h 30 : client rappelé vers 19 h, donc mardi 22 (et non lundi)", () => {
    expect(jourPromis(paris(21, 15, 30))).toBe("mardi 22 décembre");
  });
  it("vendredi 18/12 15 h 30 : 19 h tombe après 18 h, donc lundi 21", () => {
    expect(jourPromis(paris(18, 15, 30))).toBe("lundi 21 décembre");
  });
  it("lundi 21/12 17 h 30 : limite mardi 11 h, rappel vers 12 h, mardi 22", () => {
    expect(jourPromis(paris(21, 17, 30))).toBe("mardi 22 décembre");
  });
  it("lundi 21/12 8 h : limite 11 h, rappel vers 12 h, le jour même", () => {
    expect(jourPromis(paris(21, 8))).toBe("lundi 21 décembre");
  });
  it("samedi 19/12 : jour ouvré suivant", () => {
    expect(jourPromis(paris(19, 10))).toBe("lundi 21 décembre");
  });
  it("une heure de rappel posée un samedi ou un férié passe au jour ouvré suivant", () => {
    expect(jourRappelEmail(instantRappelRegimeAppel(paris(19, 11)))).toBe("lundi 21 décembre");
    expect(jourRappelEmail(instantRappelRegimeAppel(paris(25, 11)))).toBe("lundi 28 décembre");
  });
  it("18 h 00 pile reste le jour même ; 18 h 01 passe au suivant", () => {
    expect(jourRappelEmail(instantRappelRegimeAppel(paris(21, 18)))).toBe("lundi 21 décembre");
    expect(jourRappelEmail(instantRappelRegimeAppel(paris(21, 18, 1)))).toBe("mardi 22 décembre");
  });
});
