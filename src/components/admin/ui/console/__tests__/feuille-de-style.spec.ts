/**
 * « Console actuelle inchangée au pixel » : la feuille du nouveau dessin ne peut viser que des
 * éléments portant ses classes, que seul le réglage allumé pose.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(
  path.join(process.cwd(), "src/components/admin/ui/console-dessin.css"),
  "utf8",
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  // Les images-clés ne sélectionnent rien.
  .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");

const selecteurs = [...css.matchAll(/([^{}]+)\{/g)]
  .map((m) => m[1]!.trim())
  .filter((s) => !s.startsWith("@"));

/** Découpe une liste de sélecteurs aux virgules hors parenthèses. */
function liste(s: string): string[] {
  const morceaux: string[] = [];
  let profondeur = 0;
  let courant = "";
  for (const c of s) {
    if (c === "(") profondeur++;
    if (c === ")") profondeur--;
    if (c === "," && profondeur === 0) {
      morceaux.push(courant.trim());
      courant = "";
    } else courant += c;
  }
  return [...morceaux, courant.trim()].filter(Boolean);
}

describe("feuille du nouveau dessin de la console", () => {
  it("chaque sélecteur reste sous la peau ou ses tiroirs", () => {
    const tous = selecteurs.flatMap(liste);
    expect(tous.length).toBeGreaterThan(20);
    const libres = tous.filter((s) => !/\.console-(dessin|tiroir)\b/.test(s));
    expect(libres).toEqual([]);
  });

  it("aucun bleu : seules les couleurs de la charte", () => {
    for (const hex of css.match(/#[0-9a-f]{6}/gi) ?? []) {
      const [r, v, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
        number,
        number,
        number,
      ];
      expect(b, hex).toBeLessThanOrEqual(Math.max(r, v) + 8);
    }
  });
});
