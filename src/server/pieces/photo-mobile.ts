/**
 * La NORMALISATION des pièces déposées depuis un téléphone (lot 39).
 *
 * Un iPhone envoie du HEIC, un Android récent parfois du WebP : ni l'un ni l'autre ne
 * s'affiche partout (console, e-mail, PDF). Ce module reconnaît le type par les OCTETS
 * (jamais par l'extension seule), puis rend un fichier propre :
 *   · PDF : inchangé ;
 *   · JPEG / PNG / WebP / HEIC / HEIF : redressé d'après l'EXIF, métadonnées retirées
 *     (position GPS comprise), réduit à 4 096 px au plus ; HEIC et WebP → JPEG.
 *
 * ⚠️ Pourquoi `heic-convert` : le `sharp` livré (libvips précompilé) lit l'AVIF mais PAS
 * le HEVC des photos d'iPhone. `heic-convert` est du JavaScript/WASM pur : aucune
 * bibliothèque système à ajouter à l'image Docker.
 *
 * Sécurité : taille vérifiée par l'appelant AVANT toute conversion ; les dimensions d'un
 * HEIC sont lues dans l'en-tête (`ispe`) et plafonnées avant le décodage ; sharp porte
 * `limitInputPixels` (bombe de décompression) ; SVG et AVIF ne sont pas acceptés.
 * Sans `server-only` : sûr pour le worker.
 */

import sharp from "sharp";

export type TypePieceDetecte = "pdf" | "jpeg" | "png" | "webp" | "heic";

/** Plafond de pixels d'une photo décodée par sharp (≈ 100 Mpx, comme la banque d'images). */
export const PIXELS_MAX_PHOTO = 100_000_000;
/** Plafond d'un HEIC avant décodage : le décodage JS tient l'image en RGBA en mémoire. */
export const PIXELS_MAX_HEIC = 64_000_000;
/** Plus grand côté conservé : un document y reste parfaitement lisible. */
export const COTE_MAX_PHOTO = 4096;

const MARQUES_HEIC = new Set([
  "heic",
  "heix",
  "heim",
  "heis",
  "hevc",
  "hevx",
  "mif1",
  "msf1",
  "heif",
]);

function ascii(o: Uint8Array, debut: number, fin: number): string {
  return String.fromCharCode(...o.subarray(debut, fin));
}

/** Le type réel d'après les premiers octets, ou `null` (SVG, AVIF, texte, inconnu…). */
export function detecterType(o: Uint8Array): TypePieceDetecte | null {
  if (o.length >= 5 && ascii(o, 0, 5) === "%PDF-") return "pdf";
  if (o.length >= 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "jpeg";
  if (o.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => o[i] === b))
    return "png";
  if (o.length >= 12 && ascii(o, 0, 4) === "RIFF" && ascii(o, 8, 12) === "WEBP") return "webp";
  if (o.length >= 12 && ascii(o, 4, 8) === "ftyp" && MARQUES_HEIC.has(ascii(o, 8, 12)))
    return "heic";
  return null;
}

/** Les extensions que l'on accepte de rencontrer (la liste est fermée : pas de SVG). */
const EXTENSIONS: Readonly<Record<string, "pdf" | "image">> = {
  pdf: "pdf",
  jpg: "image",
  jpeg: "image",
  jpe: "image",
  png: "image",
  webp: "image",
  heic: "image",
  heif: "image",
};

/**
 * Le nom et les octets sont-ils cohérents ? Une extension connue doit annoncer la même
 * famille (PDF / image) que les octets ; une extension inconnue (svg, exe, html…) est
 * refusée ; l'absence d'extension est tolérée (le type vient des octets).
 */
export function nomCoherent(nom: string, type: TypePieceDetecte): boolean {
  const m = /\.([A-Za-z0-9]{1,10})$/.exec(nom.trim());
  if (!m) return true;
  const famille = EXTENSIONS[m[1]!.toLowerCase()];
  if (!famille) return false;
  return famille === (type === "pdf" ? "pdf" : "image");
}

/** Largeur × hauteur du plus grand `ispe` d'un HEIC, ou `null` si l'en-tête est illisible. */
export function dimensionsHeic(o: Uint8Array): { largeur: number; hauteur: number } | null {
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength);
  let meilleur: { largeur: number; hauteur: number } | null = null;
  const limite = Math.min(o.length, 4 * 1024 * 1024);
  for (let i = 4; i + 20 <= limite; i++) {
    if (o[i] === 0x69 && o[i + 1] === 0x73 && o[i + 2] === 0x70 && o[i + 3] === 0x65) {
      // « ispe » + version/flags (4) + largeur (4) + hauteur (4)
      const largeur = v.getUint32(i + 8);
      const hauteur = v.getUint32(i + 12);
      if (
        largeur > 0 &&
        hauteur > 0 &&
        (!meilleur || largeur * hauteur > meilleur.largeur * meilleur.hauteur)
      )
        meilleur = { largeur, hauteur };
    }
  }
  return meilleur;
}

export type ResultatNormalisation =
  | {
      readonly ok: true;
      readonly octets: Uint8Array;
      readonly typeMime: string;
      readonly extension: string;
    }
  | { readonly ok: false; readonly motif: "illisible" | "trop-grande" };

export async function normaliserPiece(
  type: TypePieceDetecte,
  octets: Uint8Array,
): Promise<ResultatNormalisation> {
  if (type === "pdf") {
    return { ok: true, octets, typeMime: "application/pdf", extension: "pdf" };
  }
  try {
    let source: Uint8Array = octets;
    if (type === "heic") {
      const dim = dimensionsHeic(octets);
      if (!dim) return { ok: false, motif: "illisible" };
      if (dim.largeur * dim.hauteur > PIXELS_MAX_HEIC) return { ok: false, motif: "trop-grande" };
      const { default: heicConvert } = await import("heic-convert");
      source = new Uint8Array(
        await heicConvert({ buffer: Buffer.from(octets), format: "JPEG", quality: 0.92 }),
      );
    }
    const image = sharp(source, { limitInputPixels: PIXELS_MAX_PHOTO, failOn: "error" })
      .rotate() // applique l'orientation EXIF, puis la retire
      .resize({
        width: COTE_MAX_PHOTO,
        height: COTE_MAX_PHOTO,
        fit: "inside",
        withoutEnlargement: true,
      });
    // Aucun `withMetadata` : EXIF, GPS et profil d'appareil ne sont pas recopiés.
    if (type === "png") {
      return {
        ok: true,
        octets: new Uint8Array(await image.png().toBuffer()),
        typeMime: "image/png",
        extension: "png",
      };
    }
    return {
      ok: true,
      octets: new Uint8Array(
        await image
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 90, mozjpeg: true })
          .toBuffer(),
      ),
      typeMime: "image/jpeg",
      extension: "jpg",
    };
  } catch (err) {
    if (err instanceof Error && /pixel limit/i.test(err.message)) {
      return { ok: false, motif: "trop-grande" };
    }
    return { ok: false, motif: "illisible" };
  }
}
