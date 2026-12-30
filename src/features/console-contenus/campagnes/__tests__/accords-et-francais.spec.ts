// Défauts relevés à l'écran : « 1 guides de fond » au récapitulatif, et « Invalid input »
// quand l'adresse porte un rythme inconnu.
import { describe, expect, it } from "vitest";

import { lireEntrees, repartitionParType } from "../nouvelle-pure";

describe("récapitulatif d'une nouvelle campagne", () => {
  it("accorde le libellé au singulier", () => {
    expect(repartitionParType({ guide_pilier: 1 }, 1)[0]!.libelle).toBe("guide de fond");
    expect(repartitionParType({ guide_pilier: 1 }, 2)[0]!.libelle).toBe("guides de fond");
    expect(repartitionParType({ how_to_x_in_y: 1 }, 1)[0]!.libelle).toBe("tutoriel local");
  });

  it("refuse un rythme inconnu en français", () => {
    const r = lireEntrees(
      { theme: "", famille: ["guides"], nombre: "3", rythme: "7" },
      new Date("2026-12-29T12:00:00Z"),
    );
    expect(r.ok).toBe(false);
    const erreurs = r.ok ? [] : r.erreurs;
    expect(erreurs.some((e) => e.startsWith("Le rythme est de"))).toBe(true);
    expect(erreurs).not.toContain("Invalid input");
  });
});
