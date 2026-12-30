// P4 : deux primes de présentation d'une même personne ne doivent pas se ressembler.
import { describe, expect, it } from "vitest";

import { precisionDeCooptation } from "../precision-cooptation";

const noms = new Map([
  ["b", "Dominique Essai"],
  ["c", ""],
]);

describe("précision d'une prime de présentation", () => {
  it("prime ordinaire : rien", () => {
    expect(precisionDeCooptation({ apporteurId: "a", presenteId: null }, noms)).toBeNull();
  });
  it("la personne qui présente : qui elle a présenté", () => {
    expect(precisionDeCooptation({ apporteurId: "a", presenteId: "b" }, noms)).toBe(
      "a présenté Dominique Essai",
    );
  });
  it("la personne présentée", () => {
    expect(precisionDeCooptation({ apporteurId: "b", presenteId: "b" }, noms)).toBe(
      "a été présenté(e)",
    );
  });
  it("nom illisible : dit sans nom", () => {
    expect(precisionDeCooptation({ apporteurId: "a", presenteId: "c" }, noms)).toBe(
      "a présenté une autre personne",
    );
  });
});
