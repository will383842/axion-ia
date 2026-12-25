// @vitest-environment node

/**
 * Charte v2 — parité avec `COULEURS_MARQUE`, absence de bleu, contraste, tailles minimales.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";
import { CHARTE2_COULEURS, CHARTE2_COUPLES_TEXTE } from "./couleurs";
import { CHARTE2_ESPACES, CHARTE2_PIED, CHARTE2_TYPO, TAILLE_MINIMALE_PT, mm } from "./typo";

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const canal = (v: number): number => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair! + 0.05) / (sombre! + 0.05);
}

/** Teinte en degrés (0-360) et saturation HSL. */
function teinte(hex: string): { h: number; s: number } {
  const [r, g, b] = rgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s };
}

// Construits par morceaux : ce fichier ne porte jamais les codes interdits en clair.
const BLEUS_INTERDITS = [
  ["#1F5F", "A8"],
  ["#E8F0", "FA"],
].map((p) => p.join("").toLowerCase());

describe("charte v2 — couleurs lues dans COULEURS_MARQUE", () => {
  it("chaque couleur de la charte v2 est un jeton de COULEURS_MARQUE (parité)", () => {
    const valeursMarque = new Set<string>(Object.values(COULEURS_MARQUE));
    for (const [nom, hex] of Object.entries(CHARTE2_COULEURS)) {
      expect(valeursMarque.has(hex), `${nom} = ${hex} n'est pas un jeton de la marque`).toBe(true);
    }
  });

  it("les trois couleurs de la charte sont les bonnes", () => {
    expect(CHARTE2_COULEURS.brique).toBe("#b23f16");
    expect(CHARTE2_COULEURS.fond).toBe("#faf8f3");
    expect(CHARTE2_COULEURS.mocha).toBe("#2a2520");
    expect(CHARTE2_COULEURS.texte).toBe("#1a1815");
  });

  it("aucun bleu : ni les deux bleus de la v1, ni le bleu du site, ni aucune teinte bleue", () => {
    const valeurs = Object.values(CHARTE2_COULEURS).map((v) => v.toLowerCase());
    for (const interdit of [
      ...BLEUS_INTERDITS,
      COULEURS_MARQUE.primary,
      COULEURS_MARQUE["primary-soft"],
    ]) {
      expect(valeurs).not.toContain(interdit.toLowerCase());
    }
    for (const [nom, hex] of Object.entries(CHARTE2_COULEURS)) {
      const { h, s } = teinte(hex);
      const bleue = s > 0.12 && h >= 185 && h <= 265;
      expect(bleue, `${nom} = ${hex} est bleue (teinte ${h.toFixed(0)}°)`).toBe(false);
    }
  });

  it("aucun fichier source de charte/v2 ni de templates/v2027 ne pose un code couleur en dur", () => {
    const racines = [
      join(process.cwd(), "src/server/qualiopi/documents/charte/v2"),
      join(process.cwd(), "src/server/qualiopi/documents/templates/v2027"),
    ];
    const fautifs: string[] = [];
    const parcourir = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const chemin = join(dir, e.name);
        if (e.isDirectory()) parcourir(chemin);
        else if (
          /\.tsx?$/.test(e.name) &&
          !/\.spec\.tsx?$/.test(e.name) &&
          e.name !== "couleurs.ts"
        ) {
          const src = readFileSync(chemin, "utf8")
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/^\s*\/\/.*$/gm, "");
          if (/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(/.test(src)) fautifs.push(chemin);
        }
      }
    };
    for (const r of racines) parcourir(r);
    expect(fautifs).toEqual([]);
  });

  it("chaque couple texte / fond posé atteint un contraste de 4,5", () => {
    for (const { nom, texte, fond } of CHARTE2_COUPLES_TEXTE) {
      expect(contraste(texte, fond), nom).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("charte v2 — typographie et géométrie", () => {
  it("corps 10,5 pt, légendes et pied jamais sous 8 pt", () => {
    expect(CHARTE2_TYPO.corps.taille).toBe(10.5);
    for (const t of [
      CHARTE2_TYPO.legende,
      CHARTE2_TYPO.pied,
      CHARTE2_TYPO.surTitre,
      CHARTE2_TYPO.libelle,
      CHARTE2_TYPO.courant,
    ]) {
      expect(t.taille).toBeGreaterThanOrEqual(TAILLE_MINIMALE_PT);
    }
  });

  it("titres en Manrope 800", () => {
    expect(CHARTE2_TYPO.police).toBe("Manrope");
    expect(CHARTE2_TYPO.graisses.extra).toBe(800);
  });

  it("A4, marges de 18 mm, réserve du bas assez haute pour un pied de quatre lignes", () => {
    expect(CHARTE2_ESPACES.margeCote).toBeCloseTo(mm(18), 5);
    expect(mm(18)).toBeCloseTo(51.02, 2);
    const hauteurPied =
      CHARTE2_PIED.espaceHaut +
      CHARTE2_PIED.lignesMax * CHARTE2_TYPO.pied.taille * CHARTE2_TYPO.pied.interligne +
      CHARTE2_PIED.lignesMax * CHARTE2_PIED.espaceEntreLignes;
    expect(CHARTE2_PIED.bas + hauteurPied).toBeLessThanOrEqual(CHARTE2_ESPACES.basReserve);
  });
});
