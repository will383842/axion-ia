/**
 * Convertit les 6 portraits officiels de Williams Jullin (sources JPEG, hors dossier servi) en
 * variantes carrées AVIF + WebP, 800 et 400 px, cadrées sur le visage.
 *
 *   pnpm exec tsx scripts/equipe/convertir-portraits-fondateur.mts
 *
 * Sources : scripts/equipe/sources-portraits-fondateur/williams-jullin-portrait-NN.jpg
 * Sorties : public/illustrations/equipe-fondateur/williams-jullin-portrait-NN-{800,400}.{avif,webp}
 * Le n° 15 (portrait officiel, déjà carré) est seulement réduit.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const SOURCES = join("scripts", "equipe", "sources-portraits-fondateur");
const SORTIE = join("public", "illustrations", "equipe-fondateur");

/** Centre du visage (fractions de la largeur/hauteur) et côté du carré (fraction du petit côté). `null` = pas de recadrage. */
const CADRAGE: Record<number, { fx: number; fy: number; cote: number } | null> = {
  10: { fx: 0.48, fy: 0.24, cote: 0.8 },
  11: { fx: 0.47, fy: 0.19, cote: 0.8 },
  12: { fx: 0.51, fy: 0.24, cote: 0.85 },
  13: { fx: 0.5, fy: 0.19, cote: 0.8 },
  14: { fx: 0.49, fy: 0.22, cote: 0.85 },
  15: null,
};

const borner = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

await mkdir(SORTIE, { recursive: true });
for (const [n, cadrage] of Object.entries(CADRAGE)) {
  const entree = join(SOURCES, `williams-jullin-portrait-${n}.jpg`);
  const { width = 0, height = 0 } = await sharp(entree).metadata();
  let base = sharp(entree).rotate();
  if (cadrage) {
    const cote = Math.round(Math.min(width, height) * cadrage.cote);
    // Le visage se place au tiers haut du carré.
    const left = borner(Math.round(cadrage.fx * width - cote / 2), 0, width - cote);
    const top = borner(Math.round(cadrage.fy * height - 0.38 * cote), 0, height - cote);
    base = base.extract({ left, top, width: cote, height: cote });
  }
  const carre = await base.toBuffer();
  for (const taille of [800, 400]) {
    const redim = sharp(carre).resize(taille, taille, { fit: "cover" });
    const nom = join(SORTIE, `williams-jullin-portrait-${n}-${taille}`);
    await redim.clone().avif({ quality: 55, effort: 6 }).toFile(`${nom}.avif`);
    await redim.clone().webp({ quality: 78, effort: 6 }).toFile(`${nom}.webp`);
  }
  console.log(`portrait ${n} : ok`);
}
