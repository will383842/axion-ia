/** Palettes de la fiche : les 12 jetons `--fiche-*`, sans bleu, contrastes WCAG. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  join(process.cwd(), "src/components/equipe/palettes.module.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

const JETONS = [
  "signature",
  "accent",
  "accent-fort",
  "accent-doux",
  "fond-fort",
  "texte-sur-fort",
  "fond-clair",
  "fond-alterne",
  "texte",
  "texte-doux",
  "anneau",
  "anneau-sur-fort",
] as const;

const PALETTES = ["collaboratrice", "collaborateur", null] as const;

/** Bloc de déclarations dont le sélecteur cible la palette (ou le repli `.fiche` seul). */
function bloc(palette: string | null): string {
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sels = (m[1] as string)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const cible = palette === null ? ".fiche" : `.fiche[data-palette="${palette}"]`;
    if (sels.includes(cible)) return m[2] as string;
  }
  throw new Error(`bloc ${palette ?? "repli"} introuvable`);
}
const valeurs = (palette: string | null): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of bloc(palette).matchAll(/--fiche-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g))
    out[m[1] as string] = (m[2] as string).toLowerCase();
  return out;
};

const lum = (h: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const teinteSaturation = (h: string): { t: number; s: number } => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let t = 0;
  if (d !== 0) {
    if (max === r) t = ((g - b) / d) % 6;
    else if (max === g) t = (b - r) / d + 2;
    else t = (r - g) / d + 4;
    t = (t * 60 + 360) % 360;
  }
  return { t, s: s * 100 };
};

describe.each(PALETTES)("palette %s", (palette) => {
  const v = valeurs(palette);
  it("(a) définit les 12 jetons", () => {
    for (const j of JETONS) expect(v[j], `--fiche-${j}`).toBeDefined();
    expect(Object.keys(v)).toHaveLength(12);
  });
  it("(b) la signature est le terracotta de marque", () => {
    expect(v["signature"]).toBe("#b23f16"); // hex-ok: valeur attendue du jeton (test)
  });
  it("(c) aucun bleu (teinte 190°-260° avec saturation > 20 %)", () => {
    for (const [nom, h] of Object.entries(v)) {
      const { t, s } = teinteSaturation(h);
      expect(t >= 190 && t <= 260 && s > 20, `--fiche-${nom} ${h}`).toBe(false);
    }
  });
  it("(d) contrastes", () => {
    const c = (a: string, b: string) => ratio(v[a] as string, v[b] as string);
    expect(c("texte", "fond-clair")).toBeGreaterThanOrEqual(4.5);
    expect(c("texte-sur-fort", "fond-fort")).toBeGreaterThanOrEqual(7);
    expect(c("accent-fort", "fond-clair")).toBeGreaterThanOrEqual(4.5);
    expect(c("anneau", "fond-clair")).toBeGreaterThanOrEqual(3);
    expect(c("anneau-sur-fort", "fond-fort")).toBeGreaterThanOrEqual(3);
  });
});

describe("différence entre les deux palettes", () => {
  // activé par GAB-HAB
  it.skip("(e) diffèrent d'au moins 3 jetons", () => {
    const a = valeurs("collaboratrice");
    const b = valeurs("collaborateur");
    expect(JETONS.filter((j) => a[j] !== b[j]).length).toBeGreaterThanOrEqual(3);
  });
});
