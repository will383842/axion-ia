// « echelle » : fonctions pures des graphiques V10 (DS-9). Courbe MONOTONE de Fritsch-Carlson :
// jamais sous zéro, jamais au-dessus du maximum ; zéro tracé 8 px au-dessus d'une vraie ligne de base.
import { describe, expect, it } from "vitest";

import {
  abscisses,
  ancrageInfobulle,
  cheminLisse,
  DECALAGE_ZERO,
  maximumLisible,
  ordonnee,
} from "../echelle";

const CADRE = { haut: 30, bas: 166 };
const SERIES: Record<string, number[]> = {
  plate: [5, 5, 5, 5, 5, 5],
  croissante: [0, 1, 3, 6, 10, 15],
  pic: [0, 0, 40, 0, 0, 2],
  zeros: [0, 0, 0, 0, 0, 0],
  unSeul: [7],
};

/** Lit un chemin « M x y C … » : les points d'ancrage et les points de contrôle. */
function lire(d: string) {
  const nombres = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  const ancres: [number, number][] = [[nombres[0]!, nombres[1]!]];
  const controles: [number, number][][] = [];
  for (let i = 2; i < nombres.length; i += 6) {
    controles.push([
      [nombres[i]!, nombres[i + 1]!],
      [nombres[i + 2]!, nombres[i + 3]!],
    ]);
    ancres.push([nombres[i + 4]!, nombres[i + 5]!]);
  }
  return { ancres, controles };
}

describe("maximumLisible", () => {
  it("arrondit au-dessus du maximum, avec de l'air", () => {
    expect(maximumLisible(10)).toBeGreaterThanOrEqual(11.2);
    expect(maximumLisible(0)).toBeGreaterThan(0);
    expect(maximumLisible(3000)).toBeGreaterThanOrEqual(3360);
  });
});

describe("ordonnee", () => {
  const opts = { ymax: 10, ...CADRE, decalage: DECALAGE_ZERO };
  it("place le zéro 8 px au-dessus de la base", () => {
    expect(ordonnee(0, opts)).toBe(CADRE.bas - 8);
  });
  it("ne sort jamais du cadre : ni sous zéro, ni au-dessus du maximum", () => {
    expect(ordonnee(-50, opts)).toBe(CADRE.bas - 8);
    expect(ordonnee(10, opts)).toBe(CADRE.haut);
    expect(ordonnee(999, opts)).toBe(CADRE.haut);
  });
  it("sans décalage (barres), le zéro est sur la base", () => {
    expect(ordonnee(0, { ymax: 10, ...CADRE, decalage: 0 })).toBe(CADRE.bas);
  });
});

describe("abscisses", () => {
  it("répartit les points de la marge gauche à la marge droite", () => {
    const x = abscisses(5, 320, 12);
    expect(x[0]).toBe(12);
    expect(x[4]).toBe(308);
    expect(abscisses(1, 320, 12)).toEqual([160]);
  });
});

describe("cheminLisse", () => {
  it.each(Object.entries(SERIES))(
    "série %s : aucun point hors du cadre, monotone par segment",
    (_nom, valeurs) => {
      const ymax = maximumLisible(Math.max(...valeurs, 1));
      const xs = abscisses(valeurs.length, 320, 12);
      const pts = valeurs.map(
        (v, i) =>
          [xs[i]!, ordonnee(v, { ymax, ...CADRE, decalage: DECALAGE_ZERO })] as [number, number],
      );
      const d = cheminLisse(pts);
      expect(d.startsWith("M")).toBe(true);
      const { ancres, controles } = lire(d);
      const plancher = CADRE.bas - DECALAGE_ZERO;
      for (const [, y] of ancres) {
        expect(y).toBeGreaterThanOrEqual(CADRE.haut);
        expect(y).toBeLessThanOrEqual(plancher);
      }
      controles.forEach(([c1, c2], i) => {
        const lo = Math.min(ancres[i]![1], ancres[i + 1]![1]);
        const hi = Math.max(ancres[i]![1], ancres[i + 1]![1]);
        for (const y of [c1![1], c2![1]]) {
          expect(y).toBeGreaterThanOrEqual(lo - 0.05);
          expect(y).toBeLessThanOrEqual(hi + 0.05);
        }
      });
    },
  );

  it("une série plate donne une ligne plate", () => {
    const d = cheminLisse([
      [0, 50],
      [10, 50],
      [20, 50],
    ]);
    const ys = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).filter((_, i) => i % 2 === 1).map(Number);
    expect(new Set(ys).size).toBe(1);
  });

  it("deux points : un segment droit ; zéro point : chemin vide", () => {
    expect(
      cheminLisse([
        [0, 1],
        [5, 2],
      ]),
    ).toBe("M0.0 1.0 L5.0 2.0");
    expect(cheminLisse([])).toBe("");
  });
});

describe("ancrageInfobulle : jamais de débordement horizontal à 360 px", () => {
  const LARGEUR = 328; // 360 px moins 2 × 16 px de gouttière
  const MAX = 192; // 12 rem, largeur maximale de l'info-bulle

  it("premier point à gauche, dernier à droite, milieu centré", () => {
    for (const n of [3, 6, 12]) {
      const xs = abscisses(n, 320, 14);
      expect(ancrageInfobulle(xs[0]! / 320)).toBe("debut");
      expect(ancrageInfobulle(xs[n - 1]! / 320)).toBe("fin");
    }
    expect(ancrageInfobulle(0.5)).toBe("milieu");
  });

  it("l'info-bulle reste dans le graphique pour chaque point de 1 à 12 mois", () => {
    for (let n = 1; n <= 12; n++) {
      const xs = abscisses(n, 320, 14);
      xs.forEach((x, i) => {
        const px = (x / 320) * LARGEUR;
        const a = ancrageInfobulle(x / 320);
        const gauche = a === "milieu" ? px - MAX / 2 : a === "debut" ? 0 : LARGEUR - MAX;
        const droite = gauche + MAX;
        expect(gauche, `n=${n} i=${i}`).toBeGreaterThanOrEqual(0);
        expect(droite, `n=${n} i=${i}`).toBeLessThanOrEqual(LARGEUR);
      });
    }
  });
});
