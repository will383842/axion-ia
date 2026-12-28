/**
 * L'image propre à chaque page guide (une infographie 1200 × 900, rendue par `scripts/pages-apporteurs/images/generer.mjs`)
 * et son `ImageObject`. Une page sans texte dans `textes.json` n'affiche rien et n'émet rien.
 * Droits : « image maison sans personne » (CC BY 4.0), comme `src/lib/seo/epingle-image.ts`. Aucune date.
 * Module pur, serveur seulement.
 */
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { URL_LICENCE_CC_BY_4, urlLicenceDesImages } from "@/lib/licence-images";
import { SITE_URL } from "@/lib/site-url";

import { cheminPage } from "../liens";
import TEXTES from "./textes.json";

export interface TexteImage {
  titre: string;
  accent: string;
  points: string[];
  alt: string;
  legende: string;
}

export const TEXTES_IMAGES: Readonly<Record<string, TexteImage>> = TEXTES;

export const LARGEUR_IMAGE = 1200;
export const HAUTEUR_IMAGE = 900;

export interface ImageGuide {
  chemin: string;
  alt: string;
  legende: string;
  largeur: number;
  hauteur: number;
}

export const cheminImage = (slug: string): string =>
  `/images/apporteurs/guide/${slug}-infographie.webp`;

export function imageDuGuide(slug: string): ImageGuide | null {
  const t = Object.hasOwn(TEXTES_IMAGES, slug) ? TEXTES_IMAGES[slug] : undefined;
  if (!t) return null;
  return {
    chemin: cheminImage(slug),
    alt: t.alt,
    legende: t.legende,
    largeur: LARGEUR_IMAGE,
    hauteur: HAUTEUR_IMAGE,
  };
}

export const idImageGuide = (slug: string): string => `${SITE_URL}${cheminPage(slug)}#infographie`;

export function noeudImage(slug: string): Record<string, unknown> | null {
  const image = imageDuGuide(slug);
  if (!image) return null;
  const nom = IDENTITE_LEGALE.legalName;
  const organisation = { "@id": `${SITE_URL}/#organization` };
  const url = `${SITE_URL}${image.chemin}`;
  return {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    "@id": idImageGuide(slug),
    contentUrl: url,
    url,
    width: image.largeur,
    height: image.hauteur,
    encodingFormat: "image/webp",
    caption: image.legende,
    description: image.alt,
    inLanguage: "fr-FR",
    isPartOf: { "@id": `${SITE_URL}${cheminPage(slug)}#webpage` },
    license: URL_LICENCE_CC_BY_4,
    acquireLicensePage: urlLicenceDesImages(),
    creditText: nom,
    copyrightNotice: `© ${nom} — CC BY 4.0`,
    author: {
      "@type": "Person",
      "@id": FOUNDER_PERSON_ID,
      name: FOUNDER.fullName,
      url: founderUrl(),
    },
    creator: organisation,
    copyrightHolder: organisation,
  };
}
