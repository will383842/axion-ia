import { describe, expect, it } from "vitest";

import { jetonsFiche } from "@/lib/equipe/palette";

import { PALETTES_CARTE, clePalette } from "../carte-visite-palettes";

describe("palettes de la carte", () => {
  it("parité : `vif` = `jetonsFiche(p).accent` de palette.ts", () => {
    expect(PALETTES_CARTE.collaboratrice.vif).toBe(jetonsFiche("collaboratrice").accent);
    expect(PALETTES_CARTE.collaborateur.vif).toBe(jetonsFiche("collaborateur").accent);
  });
  it("neutre : brique de la charte", () => expect(PALETTES_CARTE.neutre.vif).toBe("#b23f16"));
  it("page hors ligne → neutre, même si la fiche dit « collaboratrice »", () => {
    expect(clePalette(false, "collaboratrice")).toBe("neutre");
    expect(clePalette(true, "collaboratrice")).toBe("collaboratrice");
    expect(clePalette(true, null)).toBe("neutre");
  });
  it("les huit jetons sont présents partout", () => {
    for (const p of Object.values(PALETTES_CARTE))
      expect(Object.keys(p).sort()).toEqual([
        "clair",
        "fond",
        "halo",
        "nuit",
        "sol",
        "solc",
        "tendre",
        "vif",
      ]);
  });
});
