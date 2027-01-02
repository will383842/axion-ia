// I13 : « Retrouver mon espace » tient à 320 px, en 18 px, avec un bouton en pilule. La feuille ne vise que
// cette page : le formulaire commun reste celui des autres espaces.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(__dirname, f), "utf8");
const css = lire("retrouver.css").replace(/\/\*[\s\S]*?\*\//g, "");

describe("retrouver mon espace : lisible au téléphone", () => {
  it("le champ suit la largeur, 18 px, cible de 48 px, pilule", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(css).toContain("min-width: 0");
    expect(css).toContain("font-size: 18px");
    expect(css).toContain("min-height: 48px");
    expect(css).toContain("border-radius: var(--radius-full");
  });

  it("chaque règle reste sous [data-retrouver]", () => {
    for (const m of css.matchAll(/([^{}]+)\{/g))
      expect(m[1]!.trim()).toMatch(/^\[data-retrouver\]/);
  });

  // L'ancienne page (retour arrière) reste identique à main : seule la porte 2027, servie, est reprise.
  it("la porte 2027 pose le repère et la feuille", () => {
    expect(lire("_v2027/PorteApporteur.tsx")).toContain('data-retrouver=""');
    expect(lire("_v2027/PorteApporteur.tsx")).toContain("retrouver.css");
  });
});
