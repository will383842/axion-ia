// @vitest-environment node

/** Charte v3 « prestige » — parité des deux jetons sans miroir et contraste des textes posés. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHARTE3_COULEURS as C } from "./couleurs";
import { PEPS_PRESTIGE } from "./prestige";

const lire = (chemin: string): string => readFileSync(join(process.cwd(), chemin), "utf8");

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair! + 0.05) / (sombre! + 0.05);
}

describe("couleurs de la charte v3 « prestige »", () => {
  it("les deux jetons sont ceux de globals.css", () => {
    const css = lire("src/app/globals.css");
    for (const [jeton, hex] of Object.entries(PEPS_PRESTIGE)) {
      expect(css, jeton).toContain(`--color-${jeton}: ${hex};`);
    }
  });

  it("les textes du cachet, des cartes et des liens restent à 4,5:1 au moins", () => {
    const couples: ReadonlyArray<readonly [string, string]> = [
      [C.texte, C.safran],
      [C.texte, C.pecheClaire],
      [C.papier, C.framboise],
      [C.doux, C.fond],
      [C.briqueProfonde, C.fond],
      [C.brique, C.fond],
      [C.jauneClair, C.briqueProfonde],
    ];
    for (const [texte, fond] of couples) {
      expect(contraste(texte, fond), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
