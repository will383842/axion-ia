/**
 * Grands titres de section : une seule taille sur tout le site, celle du socle (`--fs-h2`, 56 px au plus à
 * l'ordinateur). Décision de Will du 26/12/2026 : la plus petite taille partout, pour que tout soit en harmonie.
 * Une feuille de page ne regrossit donc jamais un titre de section au-delà du socle.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = resolve(process.cwd(), "public/refonte/pages");
/** Plafond du socle : `--fs-h2: clamp(1.85rem, 1rem + 3vw, 3.5rem)`. */
const PLAFOND_REM = 3.5;
/** Feuilles tenues par une autre session au 26/12/2026 : à aligner par elle, hors de cette garde. */
const HORS_GARDE = ["implantations.css"];

function titresTropGrands(css: string): string[] {
  const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const trouves: string[] = [];
  for (const m of sansCommentaires.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selecteur = (m[1] ?? "").trim().replace(/\s+/g, " ");
    if (!/p27-h--2|-nuit \.p27-h(?![-\w])|p\.h2\b/.test(selecteur)) continue;
    const taille = /font-size:([^;}]*)/.exec(m[2] ?? "")?.[1]?.trim();
    if (!taille) continue;
    const rems = [...taille.matchAll(/([\d.]+)rem/g)].map((r) => Number(r[1]));
    const pixels = [...taille.matchAll(/([\d.]+)px/g)].map((p) => Number(p[1]) / 16);
    if (Math.max(0, ...rems, ...pixels) > PLAFOND_REM) trouves.push(`${selecteur} => ${taille}`);
  }
  return trouves;
}

describe("grands titres de section : taille du socle partout", () => {
  it("le socle garde 56 px au plus pour un titre de section", () => {
    const socle = readFileSync(resolve(process.cwd(), "public/refonte/socle-2027.css"), "utf8");
    expect(socle).toMatch(/--fs-h2:\s*clamp\(1\.85rem,\s*1rem \+ 3vw,\s*3\.5rem\)/);
  });

  it("aucune feuille de page ne regrossit un titre de section", () => {
    const fautes = readdirSync(DOSSIER)
      .filter((f) => f.endsWith(".css") && !HORS_GARDE.includes(f))
      .flatMap((f) =>
        titresTropGrands(readFileSync(resolve(DOSSIER, f), "utf8")).map((t) => `${f} : ${t}`),
      );
    expect(fautes).toEqual([]);
  });

  it("la garde voit bien un titre regrossi (témoin)", () => {
    expect(
      titresTropGrands(".p27 .p27-h--2 { font-size: clamp(1.85rem, 1rem + 4vw, 4.5rem); }"),
    ).toHaveLength(1);
    expect(titresTropGrands(".p27 .p27-h--2 { font-size: var(--fs-h2); }")).toEqual([]);
  });
});
