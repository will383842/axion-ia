import { describe, expect, it } from "vitest";

import { lireRefusDemande } from "../lecture-refus";

const ID = "11111111-1111-4111-8111-111111111111";

describe("lireRefusDemande", () => {
  it("code connu + identifiant UUID : repris", () => {
    expect(lireRefusDemande({ refus: "heure", demande: ID })).toEqual({
      demandeId: ID,
      code: "heure",
    });
  });
  it("code inconnu : ignoré", () => {
    expect(lireRefusDemande({ refus: "<script>", demande: ID })).toBeNull();
    expect(lireRefusDemande({ refus: "toString", demande: ID })).toBeNull();
  });
  it("identifiant qui n'a pas la forme d'un UUID : ignoré", () => {
    expect(lireRefusDemande({ refus: "heure", demande: "x".repeat(36) })).toBeNull();
    expect(lireRefusDemande({ refus: "heure", demande: "1" })).toBeNull();
  });
  it("valeur répétée ou absente : ignorée", () => {
    expect(lireRefusDemande({ refus: ["heure", "refus"], demande: ID })).toBeNull();
    expect(lireRefusDemande({})).toBeNull();
  });
});
