// @vitest-environment node

/** Charte v3 — parité avec `globals.css` et la charte, contraste, aucun bleu. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHARTE3_COULEURS, COUPLES_V3, FIN_DE_DEGRADE, PEPS_V3 } from "./couleurs";

const lire = (chemin: string): string => readFileSync(join(process.cwd(), chemin), "utf8");

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair! + 0.05) / (sombre! + 0.05);
}

describe("couleurs de la charte v3", () => {
  it("chaque teinte vive est celle du jeton CSS et figure dans la charte", () => {
    const css = lire("src/app/globals.css");
    const charte = lire("docs/charte/CHARTE-AXION-IA-COM.md");
    for (const [jeton, hex] of Object.entries(PEPS_V3)) {
      expect(css, jeton).toContain(`--color-${jeton}: ${hex};`);
      expect(charte, jeton).toContain(hex);
    }
    expect(charte).toContain(FIN_DE_DEGRADE);
  });

  it("aucun bleu", () => {
    for (const hex of [...Object.values(CHARTE3_COULEURS), FIN_DE_DEGRADE]) {
      const [r, g, b] = rgb(hex);
      expect(b! > r! + 20 && b! > g!, hex).toBe(false);
    }
  });

  it("chaque couple texte / fond posé a un contraste suffisant", () => {
    for (const [texte, fond, taille] of COUPLES_V3) {
      expect(contraste(texte, fond), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(
        taille === "grand" ? 3 : 4.5,
      );
    }
  });
});
