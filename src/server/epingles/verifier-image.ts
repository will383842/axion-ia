/**
 * Vérification de l'image téléchargée (plan § 2.2, « Garde-fous ») : vrai type par les octets,
 * Sharp avec plafond de pixels, dimensions réelles (rotation EXIF cuite) = dimensions déclarées,
 * ratio et largeur du type. Rien n'est écrit ici.
 */
import sharp from "sharp";
import { BORNES_PAR_TYPE, ratioPermis } from "./contrat";

export const PIXELS_MAX = 40e6;

export type MotifImage =
  | "octets_inconnus"
  | "type_different"
  | "illisible"
  | "dimensions_differentes"
  | "ratio"
  | "largeur";

export type ResultatImage = { ok: true } | { ok: false; motif: MotifImage };

function typeParLesOctets(o: Buffer): "image/png" | "image/jpeg" | null {
  if (
    o.length > 8 &&
    o[0] === 0x89 &&
    o[1] === 0x50 &&
    o[2] === 0x4e &&
    o[3] === 0x47 &&
    o[4] === 0x0d &&
    o[5] === 0x0a &&
    o[6] === 0x1a &&
    o[7] === 0x0a
  ) {
    return "image/png";
  }
  if (o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  return null;
}

export async function verifierImage(
  octets: Buffer,
  declare: { mime: string; largeur: number; hauteur: number },
): Promise<ResultatImage> {
  const vrai = typeParLesOctets(octets);
  if (!vrai) return { ok: false, motif: "octets_inconnus" };
  if (vrai !== declare.mime) return { ok: false, motif: "type_different" };
  let largeur: number | undefined;
  let hauteur: number | undefined;
  try {
    const meta = await sharp(octets, { limitInputPixels: PIXELS_MAX }).metadata();
    largeur = meta.autoOrient?.width ?? meta.width;
    hauteur = meta.autoOrient?.height ?? meta.height;
  } catch {
    return { ok: false, motif: "illisible" };
  }
  if (!largeur || !hauteur) return { ok: false, motif: "illisible" };
  if (largeur !== declare.largeur || hauteur !== declare.hauteur) {
    return { ok: false, motif: "dimensions_differentes" };
  }
  if (!ratioPermis("epingle", largeur, hauteur)) return { ok: false, motif: "ratio" };
  if (largeur < BORNES_PAR_TYPE.epingle.largeurMin) return { ok: false, motif: "largeur" };
  return { ok: true };
}
