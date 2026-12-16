/**
 * Variantes de la photo d'un collaborateur : noms de fichiers stables, logo, purge complète.
 * Module SANS `server-only` : le worker l'importe (retrait de page).
 */
import { readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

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

/** `<jeton>-p1024[-l].avif|webp`, `-p640`, `-c256` (carré). */
export function nomDisque(
  jeton: string,
  largeur: LargeurPhoto,
  format: FormatPhoto,
  avecLogo: boolean,
): string {
  const gabarit = largeur === 256 ? `c256` : `p${largeur}`;
  return `${jeton}-${gabarit}${avecLogo ? "-l" : ""}.${format}`;
}

/** Les deux fichiers lus par les routes existantes : gardés. */
export const FICHIERS_HERITES = (jeton: string): string[] => [
  `${jeton}-256.webp`,
  `${jeton}-1024.webp`,
];

/** Liste UNIQUE des fichiers d'une photo : 12 variantes + 2 hérités = 14 noms. */
export function tousLesNomsDisque(jeton: string): string[] {
  const noms: string[] = [];
  for (const l of LARGEURS_PHOTO) {
    for (const f of FORMATS_PHOTO) {
      for (const logo of [false, true]) noms.push(nomDisque(jeton, l, f, logo));
    }
  }
  return [...noms, ...FICHIERS_HERITES(jeton)];
}

export const JETON_PHOTO = /^[a-f0-9]{32}$/;
const URL_PHOTO = /^\/api\/equipe\/photo\/([a-f0-9]{32})\/(?:256|1024)$/;

export function jetonDeUrl(url: string | null): string | null {
  const t = url ? URL_PHOTO.exec(url)?.[1] : undefined;
  return t && JETON_PHOTO.test(t) ? t : null;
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

function lireLogo(): Promise<Buffer> {
  logoEnMemoire ??= readFile(join(process.cwd(), "public", "logo-axion-ia.png")).catch((e) => {
    logoEnMemoire = null;
    throw e;
  });
  return logoEnMemoire;
}

/** Pose le logo (10 % de la largeur, coins arrondis 18 %, marge 4 %) en bas à droite. */
export async function composerLogo(
  image: Buffer,
  largeur: number,
  hauteur: number,
): Promise<Buffer> {
  const cote = Math.round(largeur * 0.1);
  const marge = Math.round(largeur * 0.04);
  const masque = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cote}" height="${cote}"><rect width="${cote}" height="${cote}" rx="${Math.round(cote * 0.18)}" ry="${Math.round(cote * 0.18)}" fill="#fff"/></svg>`,
  );
  const logo = await sharp(await lireLogo())
    .resize(cote, cote, { fit: "cover" })
    .ensureAlpha()
    .composite([{ input: masque, blend: "dest-in" }])
    .png()
    .toBuffer();
  return sharp(image)
    .composite([{ input: logo, left: largeur - cote - marge, top: hauteur - cote - marge }])
    .toBuffer();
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
