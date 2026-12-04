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

import { capturerException } from "@/lib/observability/sentry-capture";
import sharp from "sharp";

export type TypePieceDetecte = "pdf" | "jpeg" | "png" | "webp" | "heic";

/** Plafond de pixels d'une photo décodée par sharp (≈ 100 Mpx, comme la banque d'images). */
export const PIXELS_MAX_PHOTO = 100_000_000;
/** Plafond d'un HEIC avant décodage : le décodage JS tient l'image en RGBA en mémoire. */
export const PIXELS_MAX_HEIC = 50_000_000;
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

/** Les sous-boîtes d'une boîte ISO-BMFF : [type, début du contenu, fin]. */
function boites(
  v: DataView,
  o: Uint8Array,
  debut: number,
  fin: number,
): Array<[string, number, number]> {
  const rendu: Array<[string, number, number]> = [];
  let i = debut;
  while (i + 8 <= fin) {
    let taille = v.getUint32(i);
    const type = ascii(o, i + 4, i + 8);
    let entete = 8;
    if (taille === 1) {
      if (i + 16 > fin) break;
      if (v.getUint32(i + 8) !== 0) break;
      taille = v.getUint32(i + 12);
      entete = 16;
    } else if (taille === 0) taille = fin - i;
    if (taille < entete || i + taille > fin) break;
    rendu.push([type, i + entete, i + taille]);
    i += taille;
  }
  return rendu;
}

/**
 * Largeur × hauteur du plus grand `ispe` d'un HEIC, ou `null` si l'en-tête est illisible.
 * Seule la boîte `meta` est parcourue (ftyp / meta / mdat au premier niveau) : un `ispe`
 * glissé dans `mdat` (les octets de l'image) n'est jamais lu.
 */
export function dimensionsHeic(o: Uint8Array): { largeur: number; hauteur: number } | null {
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength);
  let meilleur: { largeur: number; hauteur: number } | null = null;
  const lire = (debut: number, fin: number) => {
    for (const [type, d, f] of boites(v, o, debut, fin)) {
      if (type === "ispe" && f - d >= 12) {
        // version/flags (4) + largeur (4) + hauteur (4)
        const largeur = v.getUint32(d + 4);
        const hauteur = v.getUint32(d + 8);
        if (
          largeur > 0 &&
          hauteur > 0 &&
          (!meilleur || largeur * hauteur > meilleur.largeur * meilleur.hauteur)
        )
          meilleur = { largeur, hauteur };
      } else if (type === "iprp" || type === "ipco") lire(d, f);
    }
  };
  for (const [type, d, f] of boites(v, o, 0, o.length)) {
    // `meta` est une « full box » : 4 octets de version/flags avant les sous-boîtes.
    if (type === "meta") lire(d + 4, f);
  }
  return meilleur;
}

/** Une seule conversion HEIC à la fois : le décodage JS tient l'image en RGBA en mémoire. */
let fileHeic: Promise<unknown> = Promise.resolve();
function enFileHeic<T>(tache: () => Promise<T>): Promise<T> {
  const suite = fileHeic.then(tache, tache);
  fileHeic = suite.catch(() => undefined);
  return suite;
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
      // Le chargement du module est DANS la file : deux premiers imports dynamiques concurrents
      // peuvent ne pas se résoudre vers le même module (vu en test : le 2e contournait le mock).
      source = new Uint8Array(
        await enFileHeic(async () => {
          const { default: heicConvert } = await import("heic-convert");
          return heicConvert({ buffer: Buffer.from(octets), format: "JPEG", quality: 0.92 });
        }),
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
    // Rien de personnel : ni octets, ni nom de fichier, ni message d'erreur (il peut citer des données).
    // Une erreur neuve : on ne transmet ni l'originale ni sa pile.
    const nomErreur = err instanceof Error ? err.name : typeof err;
    capturerException(new Error(`conversion de photo échouée (${type})`), {
      tags: { module: "photo-mobile", typePiece: type, nomErreur },
      extra: { typePiece: type, nomErreur },
    });
    return { ok: false, motif: "illisible" };
  }
}
