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

  it("l'avertissement, qui sert aussi de couleur de texte, se lit sur blanc et sur sable", () => {
    const lum = (hex: string) => {
      const [r, v, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * v + 0.0722 * b;
    };
    const texte = /--color-admin-warning: (#[0-9a-f]{6});/.exec(css)![1]!;
    const fonds = ["#ffffff", "#f0e9da"]; // hex-ok: fonds mesurés pour le contraste
    for (const fond of fonds)
      expect((lum(fond) + 0.05) / (lum(texte) + 0.05), fond).toBeGreaterThanOrEqual(4.5);
  });

  it("largeurs minimales et titres restent sous les classes utilitaires (couche base)", () => {
    const base = /@layer base \{([\s\S]*?\n)\}/.exec(css)![1]!;
    expect(base).toMatch(/\.console-dessin \* \{\s*min-width: 0/);
    expect(base).toMatch(/\.overflow-x-auto > \* \{\s*min-width: auto/);
    expect(css.replace(base, "")).not.toMatch(/\.console-dessin \* \{\s*min-width/);
  });

  it("une seule marge : celle du cadre l'emporte sur la mise à zéro de `admin.css`", () => {
    expect(css).toMatch(
      /\.admin-layout-v2 \.admin-main\.admin-main:has\(\.console-dessin\) \{\s*padding: 24px 16px 48px/,
    );
    expect(css).toMatch(
      /\.admin-layout-v2 \.admin-main\.admin-main:has\(\.console-dessin\) \{\s*padding: 12px 16px 40px/,
    );
  });
});
