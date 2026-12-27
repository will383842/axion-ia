// @vitest-environment node
/**
 * Plan 13, F.1 et F.12 : une seule échelle de caractères et ses bornes. Les débordements (F.2) sont MESURÉS dans un
 * navigateur par `tests/e2e/refonte/apporteurs-guides.spec.ts`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { RACINE } from "./essais";

const FEUILLES = join(RACINE, "public/refonte/pages");
const feuilles = readdirSync(FEUILLES).filter((f) => /^pages-apporteurs.*\.css$/.test(f));
const lire = (f: string) =>
  readFileSync(join(FEUILLES, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Déclarations de caractères écrites hors de l'échelle commune. */
function taillesEnDur(css: string): string[] {
  const tailles = [...css.matchAll(/(?<![-\w])font-size\s*:\s*([^;}]+)/g)]
    .map((m) => m[1]!.trim())
    .filter((v) => !/^var\(--aa-t-[a-z0-9]+\)$/.test(v));
  return [...tailles, ...(css.match(/(?<![-\w])font\s*:[^;}]+/g) ?? [])];
}

describe("feuilles des pages apporteurs", () => {
  it.each(feuilles)("%s : aucun font-size en dur", (f) => {
    expect(taillesEnDur(lire(f))).toEqual([]);
  });

  it("la règle rougit sur une taille en dur et sur le raccourci `font`", () => {
    expect(taillesEnDur(".a{font-size:18px}")).toEqual(["18px"]);
    expect(taillesEnDur(".a{font: 700 2rem serif}")).toHaveLength(1);
  });

  it.each(feuilles)("%s : toutes les règles sous .p27 .aa, aucune couleur en dur", (f) => {
    const css = lire(f);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|hsla?\(/);
    for (const m of css.matchAll(/(?<=^|[{}])\s*([^{}@]+?)\s*\{/g)) {
      for (const s of m[1]!.split(",")) expect(s.trim()).toMatch(/^\.p27 \.aa\b/);
    }
  });

  it("l'échelle : texte courant 16 px au moins, petit texte 14 px au moins", () => {
    const css = lire("pages-apporteurs.css");
    const min = (v: string) => {
      const m = css.match(new RegExp(`--aa-t-${v}:\\s*(?:clamp\\()?([\\d.]+)rem`));
      return Number(m![1]) * 16;
    };
    for (const v of ["h1", "h2", "h3", "chapo", "corps"]) expect(min(v)).toBeGreaterThanOrEqual(16);
    for (const v of ["petit", "etiquette"]) expect(min(v)).toBeGreaterThanOrEqual(14);
  });

  it("focus clavier visible sur fond sombre", () => {
    expect(lire("pages-apporteurs.css")).toMatch(
      /\.p27 \.aa \.aa-sec--mocha :focus-visible\s*\{\s*outline-color: var\(--color-terracotta-on-mocha\);/,
    );
    expect(readFileSync(join(RACINE, "src/app/globals.css"), "utf8")).toContain(
      "--color-terracotta-on-mocha:",
    );
  });
});

/** Valeur en pixels d'une variable `clamp(Xrem, Yrem + Zvw, Wrem)` à une largeur donnée. */
function pixels(css: string, variable: string, largeur: number): number {
  const m = css.match(
    new RegExp(
      `--aa-t-${variable}:\\s*clamp\\(([\\d.]+)rem,\\s*([\\d.]+)rem \\+ ([\\d.]+)vw,\\s*([\\d.]+)rem\\)`,
    ),
  );
  if (!m) throw new Error(`variable --aa-t-${variable} illisible`);
  const [min, base, vw, max] = m.slice(1).map(Number) as [number, number, number, number];
  return Math.min(max * 16, Math.max(min * 16, base * 16 + (vw * largeur) / 100));
}

/** Fautes aux bornes de F.12. `chiffre` : la variable des grands chiffres. */
function fautesDEchelle(css: string, chiffre: string): string[] {
  const f: string[] = [];
  for (const l of [320, 1366, 2560]) {
    const [h1, h2] = [pixels(css, "h1", l), pixels(css, "h2", l)];
    if (h1 > 56.05) f.push(`H1 à ${l} : ${h1}`);
    if (pixels(css, chiffre, l) > 56.05) f.push(`grand chiffre à ${l}`);
    if (h2 >= h1) f.push(`H2 >= H1 à ${l}`);
  }
  // Toutes les largeurs testées à l'écran (F.2), plus 1920 : 28 à 44 px, et 40 à 44 px dès 1366.
  for (const l of [320, 380, 768, 1366, 1920, 2560]) {
    const h2 = pixels(css, "h2", l);
    const bas = l >= 1366 ? 40 : 28;
    if (h2 < bas - 0.05 || h2 > 44.05) f.push(`H2 à ${l} : ${h2}`);
  }
  if (Math.abs(pixels(css, "h2", 320) - 28) > 0.5) f.push("H2 à 320");
  if (Math.abs(pixels(css, "h1", 320) - 36) > 0.5) f.push("H1 à 320");
  return f;
}

describe("tailles des titres (F.12)", () => {
  const css = lire("pages-apporteurs.css");
  const chiffre = css.match(/\.aa-recu-n\s*\{[^}]*font-size:\s*var\(--aa-t-([a-z0-9]+)\)/)![1]!;

  it("H1, H2 et grands chiffres dans les bornes", () => {
    expect(fautesDEchelle(css, chiffre)).toEqual([]);
  });

  it("un H2 trop petit aux largeurs intermédiaires rougit", () => {
    const petit = css.replace(/(--aa-t-h2:)[^;]+/, "$1 clamp(1.25rem, 1rem + 1vw, 2.75rem)");
    const fautes = fautesDEchelle(petit, chiffre).join("\n");
    expect(fautes).toMatch(/H2 à 768/);
    expect(fautes).toMatch(/H2 à 1366/);
  });

  it("la règle rougit sur l'ancienne échelle", () => {
    const ancienne = css
      .replace(/(--aa-t-h1:)[^;]+/, "$1 clamp(2.25rem, 0.9rem + 3.8vw, 4.5rem)")
      .replace(/(--aa-t-h2:)[^;]+/, "$1 clamp(1.85rem, 1rem + 2.5vw, 3.5rem)");
    const fautes = fautesDEchelle(ancienne, chiffre).join("\n");
    expect(fautes).toMatch(/H1 à 1366/);
    expect(fautes).toMatch(/H2 à 1366/);
    expect(fautes).toMatch(/grand chiffre/);
  });
});
