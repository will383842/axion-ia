import { describe, it, expect } from "vitest";
import { libelleStatutLigne, TON_STATUT_EMAIL } from "../statut-libelles";

describe("un e-mail retenu au départ se lit « Annulé », pas « Envoyé »", () => {
  it("statut cancelled : libellé Annulé, ton neutre (le motif est affiché à côté par la fiche)", () => {
    expect(libelleStatutLigne({ status: "cancelled", bounceType: null })).toBe("Annulé");
    expect(TON_STATUT_EMAIL.cancelled).toBe("neutral");
    expect(libelleStatutLigne({ status: "cancelled", bounceType: null })).not.toBe("Envoyé");
  });
});
