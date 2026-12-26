/**
 * Boutons de partage d'un gabarit d'article : au survol, leur fond devient foncé. La règle générale
 * `[data-gabarit] a:hover` (CSS hors calque) écrase la couleur de texte Tailwind : contraste 1,39 à
 * 1,89 avant correction. jsdom ne calcule pas la cascade : on lit les feuilles et on calcule.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(resolve(__dirname, "../../..", f), "utf8");
const socle = lire("src/styles/article-v2/socle.css");
const jetons = lire("src/app/globals.css");
const barre = lire("src/components/content-gen/ArticleShareBar.tsx");

function luminance(jeton: string): number {
  const hex = new RegExp(`--color-${jeton}:\\s*#([0-9a-f]{6})`, "i").exec(jetons)?.[1];
  if (!hex) throw new Error(`jeton --color-${jeton} introuvable`);
  const [r, v, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
}

function contraste(a: string, b: string): number {
  const [clair, fonce] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair! + 0.05) / (fonce! + 0.05);
}

describe("boutons de partage des gabarits d'articles", () => {
  const regle =
    /@media \(hover: hover\) \{\s*\[data-gabarit\] \[data-aeo="share-bar"\] a:hover \{\s*color: var\(--color-([a-z-]+)\);/;

  it("la barre porte le repère visé par la feuille", () => {
    expect(barre).toContain('data-aeo="share-bar"');
  });

  it("au survol, le texte reste à 4,5:1 au moins sur chaque fond de bouton", () => {
    const texte = regle.exec(socle)?.[1];
    expect(texte, "règle de survol absente de socle.css").toBeDefined();
    const fonds = [...barre.matchAll(/hover:bg-([a-z-]+)/g)].map((m) => m[1]!);
    expect(fonds.length).toBe(3);
    for (const fond of fonds) {
      expect(contraste(texte!, fond), fond).toBeGreaterThanOrEqual(4.5);
    }
  });
});
