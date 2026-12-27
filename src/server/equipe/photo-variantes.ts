/**
 * Variantes de la photo d'un collaborateur : noms de fichiers stables, logo, purge complète.
 * Module SANS `server-only` : le worker l'importe (retrait de page).
 */
import { readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

import { FICHIERS_LOGO, LOGO_SHA256, sha256 } from "@/lib/images/logo";
import { SITE_URL } from "@/lib/site-url";
import { urlLicenceDesImages } from "@/lib/licence-images";
import { alt, echapper } from "@/server/epingles/xmp";

export const DIMENSIONS_PHOTO = {
  1024: { largeur: 1024, hauteur: 1280 },
  640: { largeur: 640, hauteur: 800 },
  256: { largeur: 256, hauteur: 256 },
} as const;

export type LargeurPhoto = 1024 | 640 | 256;
export type FormatPhoto = "avif" | "webp";

export const LARGEURS_PHOTO: readonly LargeurPhoto[] = [1024, 640, 256];
export const FORMATS_PHOTO: readonly FormatPhoto[] = ["avif", "webp"];

/** Version du logo incrusté : change avec le logo ou sa pose (nom de variante et ETag). */
export const VERSION_LOGO_PHOTO = "l2";

/** `<jeton>-p1024[-l2].avif|webp`, `-p640`, `-c256` (carré). `-l` (ancien logo rond) n'est plus jamais servi. */

export function nomDisque(
  jeton: string,
  largeur: LargeurPhoto,
  format: FormatPhoto,
  avecLogo: boolean,
): string {
  const gabarit = largeur === 256 ? `c256` : `p${largeur}`;
  return `${jeton}-${gabarit}${avecLogo ? `-${VERSION_LOGO_PHOTO}` : ""}.${format}`;
}

/** Ancien nom des variantes avec l'ancien logo : plus servi, mais encore purgé avec la photo. */
export function nomDisqueAncienLogo(jeton: string, largeur: LargeurPhoto, format: FormatPhoto) {
  return nomDisque(jeton, largeur, format, false).replace(/(\.[a-z0-9]+)$/, "-l$1");
}

/** Les deux fichiers lus par les routes existantes : gardés. */
export const FICHIERS_HERITES = (jeton: string): string[] => [
  `${jeton}-256.webp`,
  `${jeton}-1024.webp`,
];

/** Liste UNIQUE des fichiers d'une photo : 12 variantes + 6 anciennes `-l` + 2 hérités = 20 noms. */
export function tousLesNomsDisque(jeton: string): string[] {
  const noms: string[] = [];
  for (const l of LARGEURS_PHOTO) {
    for (const f of FORMATS_PHOTO) {
      for (const logo of [false, true]) noms.push(nomDisque(jeton, l, f, logo));
    }
  }
  for (const l of LARGEURS_PHOTO) {
    for (const f of FORMATS_PHOTO) noms.push(nomDisqueAncienLogo(jeton, l, f));
  }
  return [...noms, ...FICHIERS_HERITES(jeton)];
}

export const JETON_PHOTO = /^[a-f0-9]{32}$/;
const URL_PHOTO = /^\/api\/equipe\/photo\/([a-f0-9]{32})\/(?:256|1024)$/;

export function jetonDeUrl(url: string | null): string | null {
  const t = url ? URL_PHOTO.exec(url)?.[1] : undefined;
  return t && JETON_PHOTO.test(t) ? t : null;
}

/** Repère opaque de la photo qu'un écran a montrée, pour refuser un geste fait sur une page restée ouverte. */
export function empreintePhotoVue(url: string): string {
  return sha256(Buffer.from(url)).slice(0, 16);
}

/** Supprime tous les fichiers du jeton ; ignore ENOENT ; rend les chemins non supprimés. */
export async function purgerVariantesDuJeton(racine: string, jeton: string): Promise<string[]> {
  if (!JETON_PHOTO.test(jeton)) return [];
  const restants: string[] = [];
  for (const nom of tousLesNomsDisque(jeton)) {
    const chemin = join(racine, nom);
    try {
      await unlink(chemin);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== "ENOENT") {
        console.error("[equipe-photo] suppression impossible", code);
        restants.push(chemin);
      }
    }
  }
  return restants;
}

let logoEnMemoire: Promise<Buffer> | null = null;

/** Logo rectangulaire officiel (fond clair), vérifié par son empreinte. Jamais le logo rond. */
function lireLogo(): Promise<Buffer> {
  logoEnMemoire ??= readFile(join(process.cwd(), "public", FICHIERS_LOGO.clair))
    .then((octets) => {
      if (sha256(octets) !== LOGO_SHA256.clair) throw new Error("logo officiel modifié");
      return octets;
    })
    .catch((e) => {
      logoEnMemoire = null;
      throw e;
    });
  return logoEnMemoire;
}

/** Part de la largeur de la photo occupée par le logo. */
export const PART_LARGEUR_LOGO = 0.28;
/** Marge entre le cartouche et les bords bas et droit, en part de la largeur de la photo. */
export const PART_MARGE_LOGO = 0.04;
/** Cadre blanc autour du logo, en part de la largeur du logo. */
export const PART_CADRE_LOGO = 0.06;

/** Pose du cartouche (cadre blanc compris) dans une photo de `largeur` × `hauteur`, pour un logo de `hauteurLogo`. */
export function poseCartouche(largeur: number, hauteur: number, hauteurLogo: number) {
  const largeurLogo = Math.round(largeur * PART_LARGEUR_LOGO);
  const pad = Math.max(2, Math.round(largeurLogo * PART_CADRE_LOGO));
  const l = largeurLogo + 2 * pad;
  const h = hauteurLogo + 2 * pad;
  const marge = Math.round(largeur * PART_MARGE_LOGO);
  return { largeurLogo, pad, l, h, gauche: largeur - l - marge, haut: hauteur - h - marge };
}

/**
 * Incruste le logo rectangulaire d'Axion-IA.com en bas à droite, sur un cartouche blanc arrondi discret :
 * logo = 28 % de la largeur de la photo, marge 4 %. Rend un PNG (la compression se fait après).
 */
export async function composerLogo(
  image: Buffer,
  largeur: number,
  hauteur: number,
): Promise<Buffer> {
  const source = await lireLogo();
  const largeurLogo = Math.round(largeur * PART_LARGEUR_LOGO);
  const logo = await sharp(source).resize({ width: largeurLogo }).png().toBuffer();
  const meta = await sharp(logo).metadata();
  const hauteurLogo = meta.height ?? Math.round(largeurLogo * 0.424);
  const { pad, l, h, gauche, haut } = poseCartouche(largeur, hauteur, hauteurLogo);
  const rayon = Math.round(h * 0.3);
  const cartouche = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><rect width="${l}" height="${h}" rx="${rayon}" ry="${rayon}" fill="#fff" fill-opacity="0.94"/></svg>`,
  );
  return sharp(image)
    .composite([
      { input: cartouche, left: gauche, top: haut },
      { input: logo, left: gauche + pad, top: haut + pad },
    ])
    .png()
    .toBuffer();
}

/** Compose la variante avec logo depuis la variante sans logo (photos déposées avant le nouveau logo). */
export async function composerVarianteAvecLogo(
  sansLogo: Buffer,
  largeur: LargeurPhoto,
  format: FormatPhoto,
): Promise<Buffer> {
  const { largeur: L, hauteur: H } = DIMENSIONS_PHOTO[largeur];
  const png = await composerLogo(sansLogo, L, H);
  const img = sharp(png).withXmp(xmpPhotoEquipe());
  return format === "webp"
    ? img.webp({ quality: 80 }).toBuffer()
    : img.avif({ quality: 55, effort: 2 }).toBuffer();
}

/**
 * XMP des variantes publiques (WebP et AVIF, avec et sans logo) : crédit, droit d'auteur, conditions
 * d'usage et page de la personne, lus par Google Images et Bing Images. Pure : aucune horloge.
 * `WebStatement` = page de LICENCE des images (jamais l'URL de la page) ; `LicensorURL` = contact.
 */
export function xmpPhotoEquipe(): string {
  return [
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:dc="http://purl.org/dc/elements/1.1/"',
    ' xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"',
    ' xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"',
    ' xmlns:plus="http://ns.useplus.org/ldf/xmp/1.0/">',
    "<photoshop:Credit>Axion-IA.com</photoshop:Credit>",
    alt("dc:rights", "© Axion-IA.com"),
    alt("xmpRights:UsageTerms", "réutilisation sur demande"),
    "<xmpRights:Marked>True</xmpRights:Marked>",
    `<xmpRights:WebStatement>${echapper(urlLicenceDesImages())}</xmpRights:WebStatement>`,
    `<plus:Licensor><rdf:Seq><rdf:li rdf:parseType="Resource"><plus:LicensorURL>${echapper(`${SITE_URL}/fr/contact`)}</plus:LicensorURL></rdf:li></rdf:Seq></plus:Licensor>`,
    "</rdf:Description>",
    "</rdf:RDF>",
    "</x:xmpmeta>",
  ].join("");
}
