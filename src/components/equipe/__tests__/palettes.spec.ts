/** Palettes de la fiche : les 12 jetons `--fiche-*`, sans bleu, contrastes WCAG. */
import { describe, expect, it } from "vitest";
import {
  HALO_FICHE,
  styleFiche,
  JETONS_FICHE as JETONS,
  jetonsFiche,
  type PaletteFiche,
} from "@/lib/equipe/palette";

const PALETTES = ["collaboratrice", "collaborateur", null] as const;

const valeurs = (palette: PaletteFiche | null): Record<string, string> =>
  Object.fromEntries(Object.entries(jetonsFiche(palette)).map(([k, v]) => [k, v.toLowerCase()]));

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
  it("(e) diffèrent d'au moins 3 jetons", () => {
    const a = valeurs("collaboratrice");
    const b = valeurs("collaborateur");
    expect(JETONS.filter((j) => a[j] !== b[j]).length).toBeGreaterThanOrEqual(3);
  });
  it("(f) le repli sans palette garde les valeurs historiques et un halo propre à chaque palette", () => {
    expect(valeurs(null)["accent"]).toBe("#b23f16"); // hex-ok: valeur attendue du jeton (test)
    expect(HALO_FICHE.collaboratrice).toContain("prune");
    expect(HALO_FICHE.collaborateur).toContain("vert");
  });
  it("(h) le halo n'est posé que pour une fiche avec palette", () => {
    expect(styleFiche(null)["--fiche-halo"]).toBeUndefined();
    expect(styleFiche("collaboratrice")["--fiche-halo"]).toBe(HALO_FICHE.collaboratrice);
  });
  it("(g) l'anneau de focus est la couleur d'appoint de la palette, jamais le repli", () => {
    expect(valeurs("collaboratrice")["anneau"]).toBe("#8c1d5e"); // hex-ok: valeur attendue du jeton (test)
    expect(valeurs("collaborateur")["anneau"]).toBe("#1c5b38"); // hex-ok: valeur attendue du jeton (test)
  });
});
