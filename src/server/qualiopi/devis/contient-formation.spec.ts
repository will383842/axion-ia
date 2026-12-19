import { describe, expect, it } from "vitest";
import { devisContientFormation } from "./contient-formation";

describe("devisContientFormation", () => {
  it.each(["formation", "un_a_un"])("vrai pour l'activité %s", (activite) => {
    expect(devisContientFormation({ activite, lignes: [] })).toBe(true);
  });

  it.each(["audit", "implementation", "site_web", null, undefined])(
    "faux pour l'activité %s sans ligne de formation",
    (activite) => {
      expect(
        devisContientFormation({
          activite,
          lignes: [{ nature: "audit" }, {}],
        }),
      ).toBe(false);
    },
  );

  it("vrai si une ligne référence une offre du catalogue (code ou tier)", () => {
    expect(
      devisContientFormation({ activite: "audit", lignes: [{ offreCode: "AXI-OFF-001" }] }),
    ).toBe(true);
    expect(
      devisContientFormation({ activite: "audit", lignes: [{}, { offreTierId: "tier-x" }] }),
    ).toBe(true);
  });

  it("ignore une référence vide", () => {
    expect(
      devisContientFormation({ activite: "audit", lignes: [{ offreCode: " ", offreTierId: "" }] }),
    ).toBe(false);
  });

  it("vrai pour une nature formation ou journee, tolère son absence", () => {
    expect(devisContientFormation({ activite: "audit", lignes: [{ nature: "formation" }] })).toBe(
      true,
    );
    expect(devisContientFormation({ activite: "audit", lignes: [{ nature: "journee" }] })).toBe(
      true,
    );
    expect(devisContientFormation({ activite: "audit", lignes: [{ nature: "conseil" }] })).toBe(
      false,
    );
    expect(devisContientFormation({ activite: "audit" })).toBe(false);
  });
});
