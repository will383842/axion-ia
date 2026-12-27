// @vitest-environment node
/**
 * SWC transpile un littéral `/\p{…}/u` en remplaçant la classe par sa table
 * Unicode complète : 3 à 15 ko bruts dans le JavaScript de la page. Dans ces
 * composants client, l'expression se construit avec `new RegExp("\\p{…}", "u")`,
 * strictement équivalente et gérée par tous les navigateurs visés (`browserslist`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const COMPOSANTS_CLIENT = [
  "src/components/sections/FaqHubExplorer.tsx",
  "src/components/blog/CategoryArticlesFilter.tsx",
  "src/components/forms/FormulaireContactCourt.tsx",
];

/** Un littéral d'expression régulière qui contient `\p{…}`, hors commentaires. */
function litteralUnicode(source: string): boolean {
  return /\/[^/\n"`]*\\[pP]\{[^}]+\}[^/\n"`]*\/[a-z]*u/.test(source.replace(/^\s*\/\/.*$/gm, ""));
}

describe("table Unicode absente du JavaScript des pages publiques", () => {
  it("le détecteur voit un littéral et laisse passer la forme construite", () => {
    expect(litteralUnicode(String.raw`x.replace(/\p{Diacritic}/gu, "")`)).toBe(true);
    expect(litteralUnicode(String.raw`!/\p{L}/u.test(nom)`)).toBe(true);
    expect(litteralUnicode(String.raw`x.replace(new RegExp("\\p{L}", "gu"), "")`)).toBe(false);
  });

  it.each(COMPOSANTS_CLIENT)("%s", (fichier) => {
    const source = readFileSync(join(process.cwd(), fichier), "utf8");
    expect(source).toContain('new RegExp("\\\\p{');
    expect(litteralUnicode(source)).toBe(false);
  });

  it("la forme construite donne le même résultat que le littéral sur tout l'Unicode", () => {
    const ecarts: string[] = [];
    const lettre = new RegExp("\\p{L}", "u");
    const diacritique = new RegExp("\\p{Diacritic}", "u");
    for (let c = 0; c <= 0x10ffff; c += 1) {
      const s = String.fromCodePoint(c);
      if (/\p{L}/u.test(s) !== lettre.test(s)) ecarts.push(`L ${c.toString(16)}`);
      if (/\p{Diacritic}/u.test(s) !== diacritique.test(s)) ecarts.push(`D ${c.toString(16)}`);
    }
    expect(ecarts).toEqual([]);
  });
});
