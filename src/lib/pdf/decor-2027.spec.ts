// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PEPS_V3 } from "@/server/qualiopi/documents/charte/v3/couleurs";
import { PEPS, couperAuMot } from "./decor-2027";

describe("décor 2027", () => {
  it("reprend la palette vive de la charte v3, couleur pour couleur", () => {
    expect(PEPS).toEqual(PEPS_V3);
  });

  it("met en italique le mot qui suit un déterminant, sans changer le titre", () => {
    expect(couperAuMot("Automatiser vos devis avec l'IA")).toEqual([
      "Automatiser vos ",
      "devis",
      " avec l'IA",
    ]);
    expect(couperAuMot("Voir où part le temps dans un devis")[1]).toBe("temps");
    expect(couperAuMot("Sommaire")).toEqual(["Sommaire", "", ""]);
  });
});
