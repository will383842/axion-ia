// D-07 (recette lot 3) : la marque s'écrit « Axion-IA.com » dans les textes de « Ma page web ».
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("ma-page/textes.ts : nom de la marque", () => {
  it("aucun « Axion IA » (sans trait d'union ni .com)", () => {
    const source = readFileSync(join(__dirname, "textes.ts"), "utf8");
    expect(source).not.toMatch(/Axion IA/);
    expect(source).toContain("Axion-IA.com aux dirigeants de PME");
  });
});
