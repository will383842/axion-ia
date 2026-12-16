/**
 * Borne de poids des images : toute sortie du module pèse 300 Ko au plus, dimensions exactes.
 * Une carte avec photo pèse 0,5 à 1 Mo en PNG brut (mesuré : 553 Ko, 752 Ko, 997 Ko) : on repasse
 * alors en PNG à palette, puis en JPEG de moins en moins fin.
 *
 * ⚠️ Serveur seulement (sharp). Aucun import de `@/env`, `@/lib/brand`.
 */
import sharp from "sharp";

import { IVOIRE } from "./charte";

/** Poids maximal d'une image : 300 Ko. */
export const OCTETS_MAX = 300 * 1024;

export type TypeMime = "image/png" | "image/jpeg";

/** Réduit un PNG sous le plafond : palette de moins en moins riche, puis JPEG de moins en moins fin. */
export async function borner(
  png: Buffer,
  max: number = OCTETS_MAX,
): Promise<{ octets: Buffer; typeMime: TypeMime }> {
  if (png.length <= max) return { octets: png, typeMime: "image/png" };
  for (const couleurs of [256, 128, 64]) {
    const p = await sharp(png)
      .png({ palette: true, colours: couleurs, compressionLevel: 9, effort: 8 })
      .toBuffer();
    if (p.length <= max) return { octets: p, typeMime: "image/png" };
  }
  let dernier = png;
  for (const qualite of [88, 80, 72, 64, 56, 48, 40]) {
    dernier = await sharp(png)
      .flatten({ background: IVOIRE })
      .jpeg({ quality: qualite, mozjpeg: true })
      .toBuffer();
    if (dernier.length <= max) return { octets: dernier, typeMime: "image/jpeg" };
  }
  return { octets: dernier, typeMime: "image/jpeg" };
}
