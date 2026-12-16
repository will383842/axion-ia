import { describe, expect, it } from "vitest";

import { jetonsFiche } from "@/lib/equipe/palette";

import { PALETTES_CARTE, apparenceCarte } from "../carte-visite-palettes";

describe("palettes de la carte", () => {
  it("parité : `vif` = `jetonsFiche(p).accent` de palette.ts", () => {
    expect(PALETTES_CARTE.collaboratrice.vif).toBe(jetonsFiche("collaboratrice").accent);
    expect(PALETTES_CARTE.collaborateur.vif).toBe(jetonsFiche("collaborateur").accent);
  });
  it("neutre : brique de la charte", () => expect(PALETTES_CARTE.neutre.vif).toBe("#b23f16"));
  it("priorité : presenteeComme de la fiche > choix explicite de l'onglet > neutre", () => {
    const rien = { palette: null, accordPage: "n" as const };
    // 1. la fiche l'emporte sur tout, page en ligne ou non
    expect(apparenceCarte({ palette: "collaboratrice", accordPage: "f" }, "m").cle).toBe(
      "collaboratrice",
    );
    expect(apparenceCarte({ palette: "collaborateur", accordPage: "m" }, "f")).toMatchObject({
      cle: "collaborateur",
      accord: "m",
      connu: true,
    });
    // 2. sans fiche : l'accord de l'onglet, explicite seulement
    expect(apparenceCarte(rien, "f")).toMatchObject({ cle: "collaboratrice", accord: "f" });
    expect(apparenceCarte(rien, "m")).toMatchObject({ cle: "collaborateur", accord: "m" });
    expect(apparenceCarte({ palette: null, accordPage: "f" }, null).cle).toBe("collaboratrice");
    // 3. rien d'explicite : neutre (le défaut « m » de la route n'écrase plus rien)
    for (const choix of [null, undefined, "", "zz"])
      expect(apparenceCarte(rien, choix)).toMatchObject({ cle: "neutre", connu: false });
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
