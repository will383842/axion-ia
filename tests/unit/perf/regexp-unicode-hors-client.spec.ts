// @vitest-environment node
/**
 * Les cibles du `browserslist` comprennent de vieux navigateurs (« supports
 * es6-module ») : SWC remplace donc `/\p{…}/u` par la table Unicode complète, environ
 * 10 ko bruts dans le JavaScript de la page. Il réécrit AUSSI `new RegExp("\\p{…}")`
 * quand le motif est écrit dans l'appel. Dans ces composants client, le motif est une
 * constante : SWC le laisse tel quel (mesuré par un build de production).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const COMPOSANTS_CLIENT = [
  "src/components/sections/FaqHubExplorer.tsx",
  "src/components/blog/CategoryArticlesFilter.tsx",
  "src/components/forms/FormulaireContactCourt.tsx",
];

/** Une forme que SWC réécrit en table : littéral, ou motif écrit dans l'appel. */
function formeReecrite(source: string): boolean {
  const code = source.replace(/^\s*\/\/.*$/gm, "");
  const litteral = /\/[^/\n"`]*\\[pP]\{[^}]+\}[^/\n"`]*\/[a-z]*u/;
  const dansLAppel = /RegExp\(\s*["'`][^"'`]*\\[pP]\{/;
  return litteral.test(code) || dansLAppel.test(code);
}

describe("table Unicode absente du JavaScript des pages publiques", () => {
  it("le détecteur voit les deux formes réécrites et laisse passer la constante", () => {
    expect(formeReecrite(String.raw`x.replace(/\p{Diacritic}/gu, "")`)).toBe(true);
    expect(formeReecrite(String.raw`!/\p{L}/u.test(nom)`)).toBe(true);
    expect(formeReecrite(String.raw`x.replace(new RegExp("\\p{L}", "gu"), "")`)).toBe(true);
    expect(formeReecrite(String.raw`const M = "\\p{L}"; new RegExp(M, "gu")`)).toBe(false);
  });

  it.each(COMPOSANTS_CLIENT)("%s", (fichier) => {
    const source = readFileSync(join(process.cwd(), fichier), "utf8");
    expect(source).toMatch(/const MOTIF_\w+ = "\\\\p\{/);
    expect(formeReecrite(source)).toBe(false);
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
