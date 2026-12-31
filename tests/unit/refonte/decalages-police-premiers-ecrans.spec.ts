/**
 * Premiers écrans v2027 sans décalage à l'arrivée de la police (2026-12-31).
 *
 * « ch » suit la largeur du « 0 » de la police AFFICHÉE (Manrope 800 : 0,674 em ; repli : environ 0,552 em) : un bloc
 * borné en « ch » est plus étroit avant la police, puis se réorganise. Ces blocs sont donc bornés en « em ». Les pages
 * où une ligne se joue au pixel près chargent en plus le repli lettre à lettre `titres-repli.css`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string): string => readFileSync(join(process.cwd(), f), "utf8");
const css = (cle: string): string =>
  lire(`public/refonte/pages/${cle}.css`).replace(/\/\*[\s\S]*?\*\//g, "");

/** Toutes les valeurs de `max-width` des règles dont le sélecteur est exactement `selecteur`. */
function largeurs(cle: string, selecteur: string): string[] {
  const out: string[] = [];
  for (const [, sel, corps] of css(cle).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (sel!.trim() !== selecteur) continue;
    const m = /max-width:\s*([^;}]+)/.exec(corps!);
    if (m) out.push(m[1]!.trim());
  }
  return out;
}

const BLOCS: ReadonlyArray<readonly [string, string]> = [
  ["carrieres", ".p27 .car-hero .p27-h--1"],
  ["carrieres", ".p27 .car-lead"],
  ["carriere-offre", ".p27 .cof-hero .p27-h--1"],
  ["carriere-offre", ".p27 .cof-lead"],
  ["secteur-fiche", ".p27 .sc-pg .sf-hero h1.sc-h1"],
  ["prestation-ville", ".p27 .pv-pg .p27-h--1"],
  ["prestation-ville", ".p27 .pv-appui"],
  ["formation-fiche", ".p27 .fo-hero .p27-h--1"],
  ["formation-fiche", ".p27 .fo-appui"],
  ["implantations", ".p27 .im-pg .p27-h--1"],
  ["implantations", ".p27 .im-appui"],
  ["implantations", ".p27 .im-hub .imh-hero .p27-h--1"],
  ["tarifs", ".p27 #hero-heading"],
  ["tarifs", ".p27 .c-h1"],
  ["tarifs", ".p27 .h2"],
];

describe("premiers écrans : largeurs indépendantes de la police affichée", () => {
  it.each(BLOCS)("%s « %s » n'est jamais borné en ch", (cle, selecteur) => {
    const l = largeurs(cle, selecteur);
    expect(l.length).toBeGreaterThan(0);
    for (const v of l) expect(v).toMatch(/^(?:[\d.]+em|none)$/);
  });

  it("le repli lettre à lettre n'utilise que des polices locales", () => {
    const repli = css("titres-repli");
    expect(repli).toContain('font-family: "Manrope Repli Titres"');
    expect(repli).toContain('font-family: "Fraunces Repli Titres"');
    expect(repli).not.toContain("url(");
    expect(repli).not.toMatch(/(^|\})\s*\./);
  });

  it("les pages qui le nomment le chargent", () => {
    for (const cle of ["implantations", "carriere-offre"])
      expect(css(cle)).toContain('"Manrope Repli Titres"');
    for (const f of [
      "src/app/[locale]/implantations/_v2027/commun.tsx",
      "src/app/[locale]/carrieres/[slug]/_v2027/Corps.tsx",
    ])
      expect(lire(f)).toContain('<FeuillePage2027 cle="titres-repli" />');
  });
});
