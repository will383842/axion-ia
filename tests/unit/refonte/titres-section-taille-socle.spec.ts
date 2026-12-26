/**
 * Grands titres de section : une seule taille sur tout le site, celle du socle (`--fs-h2`, 56 px au plus à
 * l'ordinateur). Décision de Will du 26/12/2026 : la plus petite taille partout, pour que tout soit en harmonie.
 * Une feuille de page ne regrossit donc jamais un titre de section au-delà du socle, ni par `font-size`, ni par le
 * raccourci `font`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = resolve(process.cwd(), "public/refonte/pages");
/** Plafond du socle : `--fs-h2: clamp(1.85rem, 1rem + 3vw, 3.5rem)`. */
const PLAFOND_REM = 3.5;
/** Sélecteurs des titres de section : socle (`p27-h--2`, bandeau nuit) et maquettes (`.h2`, `.cu-h2`, `.hb-h2`). */
const TITRE_DE_SECTION = /p27-h--2|-nuit \.p27-h(?![-\w])|\.(?:h2|cu-h2|hb-h2)(?![-\w])/;
/** L'ancienne grande taille (72 px au plus), quelle que soit la façon de l'écrire. */
const ANCIENNE_GRANDE_TAILLE = /clamp\(\s*1\.85rem,\s*1rem \+ 4vw,\s*4(?:\.5)?rem\s*\)/;

const sansCommentaires = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

function titresTropGrands(css: string): string[] {
  const trouves: string[] = [];
  for (const m of sansCommentaires(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selecteur = (m[1] ?? "").trim().replace(/\s+/g, " ");
    if (!TITRE_DE_SECTION.test(selecteur)) continue;
    for (const d of (m[2] ?? "").matchAll(/(?:^|;)\s*(?:font|font-size)\s*:([^;]*)/g)) {
      const valeur = (d[1] ?? "").trim();
      const rems = [...valeur.matchAll(/([\d.]+)rem/g)].map((r) => Number(r[1]));
      const pixels = [...valeur.matchAll(/([\d.]+)px/g)].map((p) => Number(p[1]) / 16);
      if (Math.max(0, ...rems, ...pixels) > PLAFOND_REM) trouves.push(`${selecteur} => ${valeur}`);
    }
  }
  return trouves;
}

const feuilles = (): string[] => readdirSync(DOSSIER).filter((f) => f.endsWith(".css"));
const lire = (f: string): string => readFileSync(resolve(DOSSIER, f), "utf8");

describe("grands titres de section : taille du socle partout", () => {
  it("le socle garde 56 px au plus pour un titre de section", () => {
    const socle = readFileSync(resolve(process.cwd(), "public/refonte/socle-2027.css"), "utf8");
    expect(socle).toMatch(/--fs-h2:\s*clamp\(1\.85rem,\s*1rem \+ 3vw,\s*3\.5rem\)/);
  });

  it("aucune feuille de page ne regrossit un titre de section", () => {
    const fautes = feuilles().flatMap((f) => titresTropGrands(lire(f)).map((t) => `${f} : ${t}`));
    expect(fautes).toEqual([]);
  });

  it("l'ancienne grande taille n'est plus écrite nulle part", () => {
    const restes = feuilles().filter((f) => ANCIENNE_GRANDE_TAILLE.test(sansCommentaires(lire(f))));
    expect(restes).toEqual([]);
  });

  it("la garde voit bien un titre regrossi (témoin)", () => {
    expect(
      titresTropGrands(".p27 .p27-h--2 { font-size: clamp(1.85rem, 1rem + 4vw, 4.5rem); }"),
    ).toHaveLength(1);
    expect(
      titresTropGrands(".p27 .h2{font:800 clamp(1.85rem,1rem + 4vw,4.5rem)/1.04 var(--font-sans)}"),
    ).toHaveLength(1);
    expect(titresTropGrands(".p27 .cu-h2{color:red;font:800 72px/1 var(--cu-sans)}")).toHaveLength(
      1,
    );
    expect(titresTropGrands(".p27 .p27-h--2 { font-size: var(--fs-h2); }")).toEqual([]);
    expect(titresTropGrands(".p27 .h2{font:800 var(--fs-h2)/1.04 var(--font-sans)}")).toEqual([]);
  });
});
