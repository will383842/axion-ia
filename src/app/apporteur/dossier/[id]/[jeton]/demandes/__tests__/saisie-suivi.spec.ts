// @vitest-environment node
// relecture de la PR 3825, parcours 5 : le cookie de saisie n'est relu que pour SA demande, et sous une forme fermée.
import { describe, expect, it } from "vitest";

import { encoderSaisieSuivi, lireSaisieSuivi } from "../saisie-suivi";

const DEM = "11111111-1111-4111-8111-111111111111";

describe("cookie de saisie du suivi", () => {
  it("aller-retour pour la même demande", () => {
    const brut = encoderSaisieSuivi({ demandeId: DEM, geste: "prevu", choix: null, note: "Note" });
    expect(lireSaisieSuivi(brut, DEM)).toEqual({
      demandeId: DEM,
      geste: "prevu",
      choix: null,
      note: "Note",
    });
  });
  it("autre demande, JSON illisible ou codes hors forme : ignorés", () => {
    const brut = encoderSaisieSuivi({ demandeId: DEM, geste: "prevu", choix: null, note: "x" });
    expect(lireSaisieSuivi(brut, "22222222-2222-4222-8222-222222222222")).toBeNull();
    expect(lireSaisieSuivi("{pas du json", DEM)).toBeNull();
    expect(lireSaisieSuivi(JSON.stringify({ d: DEM, g: "<script>", c: "A B", n: 3 }), DEM)).toEqual(
      { demandeId: DEM, geste: null, choix: null, note: null },
    );
  });
});
