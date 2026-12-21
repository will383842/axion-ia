// Correctif E2 : à 390 px et texte à 200 %, « Quitter » reste à l'écran SANS toucher au HTML de EspaceCadre
// (l'instantané protégé ne se régénère jamais). Mesuré dans Chromium (390 px, texte ×2, menu complet avec
// commissions et menu simplifié) : défilement horizontal 502 / 529 px avant, 390 px après ; « Quitter » à
// 374 / 378 px. jsdom ne mesure rien : ce test fige la feuille de style et son branchement.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "src/app/apporteur");
const css = readFileSync(join(DIR, "espace-apporteur.css"), "utf8");
const layout = readFileSync(join(DIR, "layout.tsx"), "utf8");

describe("espace apporteur : en-tête du téléphone à 200 %", () => {
  it("la barre du haut peut passer sur deux lignes au lieu de pousser « Quitter » hors de l'écran", () => {
    expect(css).toMatch(/header\.h-14\[class\*="bg-mocha"\]\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/height:\s*auto/);
    expect(css).toMatch(/min-height:\s*3\.5rem/);
    expect(css).toMatch(/:last-child\s*\{[^}]*margin-left:\s*auto/);
  });

  it("sous 375 px, marges latérales réduites à 8 px (la barre garde 56 px à taille normale à 360 px)", () => {
    expect(css).toMatch(
      /@media\s*\(max-width:\s*374px\)\s*\{\s*header\.h-14\[class\*="bg-mocha"\]\s*\{[^}]*padding-inline:\s*8px/,
    );
  });

  it("la marque n'est jamais rognée", () => {
    expect(css).not.toMatch(/overflow\s*:\s*hidden/);
    expect(css).not.toMatch(/text-overflow/);
  });

  it("écran de 195 px (zoom 200 % sur 390 px) : barre du bas à deux colonnes, rien de rogné, place sous le contenu", () => {
    const bloc = /@media\s*\(max-width:\s*239px\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(bloc).toMatch(
      /nav\.grid\[class\*="bottom-0"\]\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    );
    expect(bloc).toMatch(/nav\.grid\[class\*="bottom-0"\]\s*\{[^}]*height:\s*auto/);
    expect(bloc).toMatch(/main#contenu\s*\{[^}]*padding-bottom/);
    expect(bloc).toMatch(/:last-child\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(bloc).not.toMatch(/overflow\s*:\s*hidden|white-space|font-size/);
  });

  it("la feuille n'est chargée que par la coquille de l'espace apporteur", () => {
    expect(layout).toContain('import "./espace-apporteur.css";');
  });
});
