/**
 * Espacements définis (23/12/2026) : `var(--s-N)` sans définition rend toute la déclaration invalide (marge
 * intérieure nulle, encart collé au bord), sans aucune erreur visible. Toute variable `--s-N` utilisée dans
 * `public/refonte/` doit donc être définie dans le socle ou dans la même feuille.
 *
 * Limite : la portée du sélecteur n'est pas lue. Une feuille qui définit `--s-5` sous `.p27 .bgp` seulement passerait
 * pour ses éléments hors de `.bgp` ; c'est pourquoi le socle doit porter l'échelle entière, sans trou (second test).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = resolve(__dirname, "../../../public/refonte");
const SOCLE = join(RACINE, "socle-2027.css");

const lire = (chemin: string) =>
  readFileSync(chemin, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const definies = (css: string) =>
  new Set([...css.matchAll(/(--s-\d+)\s*:/g)].map((m) => m[1] as string));

const feuilles = readdirSync(RACINE, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".css"))
  .map((f) => join(RACINE, f));
const socle = definies(lire(SOCLE));

describe("espacements --s-N de public/refonte", () => {
  it("chaque var(--s-N) est définie dans le socle ou dans la même feuille", () => {
    expect(feuilles.length).toBeGreaterThan(50);
    const manquantes: string[] = [];
    let usages = 0;
    for (const f of feuilles) {
      const css = lire(f);
      const locales = definies(css);
      for (const m of css.matchAll(/var\(\s*(--s-\d+)/g)) {
        usages += 1;
        const nom = m[1] as string;
        if (socle.has(nom) || locales.has(nom)) continue;
        const ligne = css.slice(0, m.index).split("\n").length;
        manquantes.push(`${relative(RACINE, f)}:${ligne} ${nom}`);
      }
    }
    expect(usages).toBeGreaterThan(100);
    expect(manquantes).toEqual([]);
  });

  it("le socle porte l'échelle entière, de --s-1 à --s-9", () => {
    const attendues = Array.from({ length: 9 }, (_, i) => `--s-${i + 1}`);
    expect(attendues.filter((v) => !socle.has(v))).toEqual([]);
  });
});
