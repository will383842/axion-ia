/**
 * Feuille `espaces-connectes.css` : deux défauts que rien ne signalait.
 *
 *  - `.esp @keyframes pulse{…}` est une règle invalide : le navigateur l'ignore, et le squelette de chargement ne
 *    s'anime pas. Une `@keyframes` se pose au premier niveau, sous un nom propre à la feuille (les noms d'animation
 *    sont globaux : `pulse` est aussi celui de Tailwind).
 *  - la pastille recomptée après un envoi écrivait « (2) » sans l'espace que porte le texte du serveur « (3) ». L'écran
 *    ne change pas (la marge de la pastille fait l'écart) ; c'est le texte généré qui se collait au libellé.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  resolve(process.cwd(), "public/refonte/pages/espaces-connectes.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** Ce qui précède chaque `@keyframes` : le nombre de blocs encore ouverts et l'amorce de sa propre règle. */
const keyframes = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => {
  const avant = css.slice(0, m.index);
  return {
    nom: m[1]!,
    profondeur: avant.split("{").length - avant.split("}").length,
    amorce: avant.slice(Math.max(avant.lastIndexOf("}"), avant.lastIndexOf("{")) + 1).trim(),
  };
});

describe("espaces-connectes.css", () => {
  it("chaque @keyframes est au premier niveau, sans sélecteur devant, sous un nom propre à la feuille", () => {
    expect(keyframes.map((k) => k.nom)).toContain("esp-pulse");
    for (const k of keyframes) {
      expect(k.nom).toMatch(/^esp-/);
      expect(k.profondeur, k.nom).toBe(0);
      expect(k.amorce, k.nom).toBe("");
    }
  });

  it("chaque animation utilisée est déclarée dans la feuille, et le squelette s'anime", () => {
    const usages = [...css.matchAll(/[{;]\s*animation(?:-name)?\s*:\s*([\w-]+)/g)]
      .map((m) => m[1]!)
      .filter((nom) => nom !== "none");
    expect(usages).toContain("esp-pulse");
    const declarees = keyframes.map((k) => k.nom);
    for (const nom of usages) expect(declarees).toContain(nom);
    expect(css).toMatch(/\.esp \.sk\{animation:esp-pulse /);
  });

  it("le nombre recompté de la pastille est séparé du libellé par une espace", () => {
    const contenus = [...css.matchAll(/content:([^;}]*counter\(reste\)[^;}]*)/g)].map((m) => m[1]);
    expect(contenus).toEqual(['" (" counter(reste) ")"']);
  });
});
