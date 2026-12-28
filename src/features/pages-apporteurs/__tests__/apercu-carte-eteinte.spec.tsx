/** Interrupteurs à `false` : la carte et la ligne de parrainage disparaissent du rendu et des textes contrôlés. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ApercuCarte } from "../apercus/ApercuCarte";
import { Montage } from "../apercus/Montage";
import { AVANTAGES } from "../avantages";
import { chiffresPages } from "../chiffres";
import { ligneParrainage, NOTE_DES_FLYERS } from "../formules";
import { zones } from "../textes";
import { temoin } from "./essais";

vi.mock("../apercus/mots", async (original) => ({
  ...(await original<typeof import("../apercus/mots")>()),
  APERCU_CARTE_AFFICHE: false,
}));
vi.mock("../avantages", async (original) => ({
  ...(await original<typeof import("../avantages")>()),
  PARRAINAGE_AFFICHE: false,
}));

describe("interrupteurs éteints", () => {
  it("aucune carte dessinée", () => {
    expect(renderToStaticMarkup(<ApercuCarte idLegende="x" />)).toBe("");
    expect(renderToStaticMarkup(<Montage />)).not.toContain("aa-ap--carte");
  });

  it("ni la note des flyers ni les supports prêts ne promettent la carte", () => {
    const supports = AVANTAGES["outils-prets"]!.texte(chiffresPages(true));
    expect(NOTE_DES_FLYERS).not.toContain("carte");
    expect(supports).not.toContain("carte");
  });

  it("ni légende de carte ni ligne de parrainage dans les zones", () => {
    const p = temoin();
    p.vitrine = {
      intertitre: "Quels outils ?",
      espace: "a",
      pageWeb: "b",
      carte: "légende de la carte",
    };
    const t = zones(p, chiffresPages(true)).flatMap((z) => z.textes);
    expect(t).not.toContain("légende de la carte");
    expect(t).not.toContain(ligneParrainage());
  });
});
