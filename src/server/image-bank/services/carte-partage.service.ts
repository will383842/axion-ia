/** Rendu de la carte de partage 1200 × 630 d'une image de la galerie (voir `src/lib/galerie/carte-partage.ts`). */
import sharp from "sharp";

import { CARTE_PARTAGE } from "@/lib/galerie/carte-partage";

/** Tons de la charte (§ 4) : ivoire `--color-bg`, mocha `--color-mocha`. */
export const FOND_CLAIR = { r: 0xfa, g: 0xf8, b: 0xf3 };
export const FOND_SOMBRE = { r: 0x2a, g: 0x25, b: 0x20 };

/** Charte § 13.5 : moins de 300 Ko par fichier publié. */
export const POIDS_MAX = 300 * 1024;

type Rvb = { r: number; g: number; b: number };

const clarte = (c: Rvb): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * Fond des marges.
 *  - Image détourée (logo) : le ton qui s'oppose au dessin, sinon un logo à texte blanc disparaît sur l'ivoire.
 *  - Image pleine : le ton le plus proche de son bord, pour une transition douce.
 */
async function choisirFond(image: Buffer): Promise<Rvb> {
  const { data, info } = await sharp(image)
    .resize(64, 64, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let transparents = 0;
  let sombres = 0;
  let clairs = 0;
  let bord = 0;
  let nBord = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      const c = clarte({ r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 });
      if ((data[i + 3] ?? 255) < 128) {
        transparents++;
        continue;
      }
      if (c > 200) clairs++;
      else if (c < 90) sombres++;
      if (x === 0 || y === 0 || x === info.width - 1 || y === info.height - 1) {
        bord += c;
        nBord++;
      }
    }
  }
  if (transparents > 0.02 * info.width * info.height) {
    return clairs > sombres ? FOND_SOMBRE : FOND_CLAIR;
  }
  return nBord > 0 && bord / nBord < 128 ? FOND_SOMBRE : FOND_CLAIR;
}

/** L'image entière, centrée, jamais coupée, sur 1200 × 630 px. JPEG de moins de 300 Ko. `xmp` : crédit à écrire. */
export async function rendreCartePartage(source: Buffer, xmp?: string | null): Promise<Buffer> {
  const { largeur: width, hauteur: height } = CARTE_PARTAGE;
  // Sens de l'appareil photo appliqué d'abord : la carte montre l'image telle qu'elle s'affiche sur la page.
  const droite = await sharp(source).autoOrient().toBuffer();
  const fond = await choisirFond(droite);
  const carte = await sharp(droite)
    .resize({ width, height, fit: "contain", background: { ...fond, alpha: 1 } })
    .flatten({ background: fond })
    .toColourspace("srgb")
    .png({ compressionLevel: 1 })
    .toBuffer();
  let jpeg = Buffer.alloc(0);
  for (const quality of [88, 80, 70, 60]) {
    const sortie = sharp(carte).jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:4:4" });
    jpeg = await (xmp ? sortie.withXmp(xmp) : sortie).toBuffer();
    if (jpeg.length <= POIDS_MAX) break;
  }
  return jpeg;
}
