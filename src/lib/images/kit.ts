/**
 * Formats du kit réseaux sociaux (lot 8) : 1080 × 1080, 1080 × 1350, 1080 × 1920, 1000 × 1500 et
 * 1280 × 720, générés par le module d'images, avec les mêmes règles de style que le canevas partagé
 * (mêmes rôles, même socle, mêmes polices). Tout est un template : aucune donnée propre à une
 * personne n'est écrite ici, elle vient du rôle (`collaborateur`, `article`, …).
 *
 * Plus qu'un rendu : chaque sortie est BORNÉE à 300 Ko (JPEG ou PNG), dimensions exactes. Une
 * photo en pleine page pèse 1 à 2 Mo en PNG brut : on repasse alors en PNG à palette, puis en JPEG.
 *
 * ⚠️ Serveur seulement (sharp). Aucun import de `@/env`, `@/lib/brand`.
 */
import sharp from "sharp";

import { IVOIRE } from "./charte";
import { FORMATS, type NomFormat } from "./formats";
import { altImage, rendreImage } from "./index";
import type { DonneesEntree, Role } from "./regles";

/** Poids maximal d'une image du kit : 300 Ko. */
export const OCTETS_MAX_KIT = 300 * 1024;

export interface FormatKit {
  /** Identifiant stable, utilisé dans l'URL : `/api/og/kit/<id>`. */
  id: string;
  format: NomFormat;
  l: number;
  h: number;
  libelle: string;
}

export const FORMATS_KIT: readonly FormatKit[] = [
  { id: "carre", format: "carre", ...FORMATS.carre, libelle: "Carré" },
  { id: "portrait-4-5", format: "portrait45", ...FORMATS.portrait45, libelle: "Portrait 4:5" },
  { id: "story", format: "story", ...FORMATS.story, libelle: "Story et vertical 9:16" },
  { id: "epingle", format: "epingle", ...FORMATS.epingle, libelle: "Épingle 2:3" },
  { id: "miniature", format: "miniature", ...FORMATS.miniature, libelle: "Miniature 16:9" },
];

/** Formes acceptées en entrée : identifiant, nom du module ou dimensions (`1080x1350`). */
export function formatKit(demande: string): FormatKit | null {
  const d = demande.trim().toLowerCase().replace("×", "x");
  return FORMATS_KIT.find((f) => f.id === d || f.format === d || `${f.l}x${f.h}` === d) ?? null;
}

export interface ImageKit {
  octets: Buffer;
  typeMime: "image/png" | "image/jpeg";
  l: number;
  h: number;
  alt: string;
}

/** Réduit un PNG sous le plafond : palette de moins en moins riche, puis JPEG de moins en moins fin. */
export async function borner(
  png: Buffer,
  max: number = OCTETS_MAX_KIT,
): Promise<{
  octets: Buffer;
  typeMime: "image/png" | "image/jpeg";
}> {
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

/** Rend un rôle dans un format du kit, sous 300 Ko, dimensions exactes. */
export async function rendreImageKit<R extends Role>(
  role: R,
  donnees: DonneesEntree<R>,
  format: NomFormat,
): Promise<ImageKit> {
  const brut = Buffer.from(await (await rendreImage(role, donnees, format)).arrayBuffer());
  const { octets, typeMime } = await borner(brut);
  return { octets, typeMime, ...FORMATS[format], alt: altImage(role, donnees) };
}

/** Données structurées `ImageObject` d'une image du kit (le texte alternatif sert de description). */
export function imageObjetKit(url: string, f: FormatKit, alt: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    contentUrl: url,
    url,
    width: f.l,
    height: f.h,
    caption: alt,
    description: alt,
  };
}
