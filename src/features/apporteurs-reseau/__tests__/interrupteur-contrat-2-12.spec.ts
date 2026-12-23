/**
 * Interrupteur du contrat 2.12 : valeur exacte « true » ET interrupteur 2.11 actif. Éteint par défaut.
 *
 * Mutations qui font rougir : allumer par « 1 » ou « TRUE » ; allumer sans la 2.11.
 */
import { describe, expect, it } from "vitest";

import { contrat2_11Actif } from "../interrupteur-contrat-2-11";
import { contrat2_12Actif } from "../interrupteur-contrat-2-12";

const LES_DEUX = { APPORTEURS_CONTRAT_2_11: "true", APPORTEURS_CONTRAT_2_12: "true" };

describe("contrat2_12Actif", () => {
  it("absent, « 1 », « TRUE » ou 2.12 seule : faux", () => {
    expect(contrat2_12Actif({})).toBe(false);
    expect(contrat2_12Actif({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(false);
    expect(contrat2_12Actif({ ...LES_DEUX, APPORTEURS_CONTRAT_2_12: "1" })).toBe(false);
    expect(contrat2_12Actif({ ...LES_DEUX, APPORTEURS_CONTRAT_2_12: "TRUE" })).toBe(false);
    expect(contrat2_12Actif({ APPORTEURS_CONTRAT_2_12: "true" })).toBe(false);
  });

  it("les deux à « true » : suit l'interrupteur 2.11 (et sa garde sur la notice)", () => {
    expect(contrat2_11Actif(LES_DEUX)).toBe(true);
    expect(contrat2_12Actif(LES_DEUX)).toBe(true);
  });
});
