import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(process.cwd(), "public/refonte", f), "utf8");
const pour = lire("pages/pour.css");
const socle = lire("socle-2027.css");

describe("/fr/pour/* : haut de page et marges (feuilles statiques)", () => {
  it("le héros posé dans .p27-in garde ses deux colonnes dès 900 px", () => {
    expect(pour).toMatch(
      /@media\(min-width:900px\)\{\.p27 \.sc-pg \.p27-in>\.sc-hero\{display:grid;grid-template-columns:minmax\(0,7fr\) minmax\(0,5fr\)/,
    );
  });
  it("la marge de Section et celle du héros ne s'additionnent plus", () => {
    expect(pour).toContain(".p27 .sc-pg .p27-sec:has(.sc-hero){padding-block:");
    expect(pour).toContain(".p27 .sc-pg .p27-in>.sc-hero{padding-block:0;overflow:visible}");
  });
  it("les marges .pub-* ont la portée .sc-pg qui bat `ul{margin:0}`", () => {
    for (const c of ["pub-gains", "pub-enj", "pub-jr"]) {
      expect(pour).toContain(`.p27 .sc-pg .${c}`);
    }
    expect(pour).toContain(".p27 .sc-pg .pub-intro{margin-top");
    expect(pour).toContain(".p27 .sc-pg .p27-h{margin-bottom");
  });
  it("le fil d'Ariane aligne ses éléments et son séparateur reste visible", () => {
    expect(socle).toMatch(/\.p27 \.p27-fil li \{\s*display: inline-flex;\s*align-items: center;/);
    expect(socle).toMatch(
      /\.p27 \.p27-fil li \+ li::before \{[^}]*color: currentcolor;[^}]*opacity: 0\.7/,
    );
  });
  it("aucune taille de texte sous 1rem dans les feuilles de la PR", () => {
    for (const css of [socle, lire("pages/maillage.css")]) {
      expect(css).not.toMatch(/font(-size)?:[^;]*(?<![0-9])0?\.[0-9]+rem/);
    }
  });
});
