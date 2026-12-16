// Contrôles communs à TOUTES les sorties « imprimeur » (carte, fiches A4/A5, affiche S03, S07-S11).
// Un seul endroit : les specs PDF l'appellent, aucune ne recopie les expressions.
import { inflateSync } from "node:zlib";
import { expect } from "vitest";

const PT = 72 / 25.4;

/** Tout le contenu du PDF, flux décompressés compris (pour y chercher des polices ou des images). */
export function contenuPdf(b: Buffer): string {
  const brut = b.toString("latin1");
  const flux: string[] = [brut];
  for (const f of brut.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      flux.push(inflateSync(Buffer.from(f[1] ?? "", "latin1")).toString("latin1"));
    } catch {
      /* flux non compressé ou binaire : ignoré */
    }
  }
  return flux.join("\n");
}

/** Polices incorporées (FontFile) ET aucune police standard non incorporée (Helvetica, Times, Courier). */
export function exigerPolicesIncorporees(b: Buffer): void {
  const tout = contenuPdf(b);
  expect(tout).toMatch(/\/FontFile[23]?\s/);
  expect(tout).not.toMatch(/\/BaseFont\s*\/(?:Helvetica|Times|Courier)/);
}

/** Chaque page du PDF a exactement ces dimensions (en mm) ; `nbPages` si on veut aussi le compte. */
export function exigerPagesMm(b: Buffer, [largeur, hauteur]: [number, number], nbPages?: number) {
  const boites = [
    ...b.toString("latin1").matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g),
  ];
  expect(boites.length).toBeGreaterThan(0);
  if (nbPages !== undefined) expect(boites).toHaveLength(nbPages);
  for (const m of boites) {
    expect(Number(m[1])).toBeCloseTo(largeur * PT, 1);
    expect(Number(m[2])).toBeCloseTo(hauteur * PT, 1);
  }
}
