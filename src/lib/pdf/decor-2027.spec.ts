// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PEPS, couperAuMot } from "./decor-2027";

describe("décor 2027", () => {
  it("reprend la palette vive de la charte (`--color-pep-*`), couleur pour couleur", () => {
    const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
    for (const [nom, valeur] of Object.entries(PEPS)) {
      expect(css, nom).toContain(`--color-${nom}: ${valeur};`);
    }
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
