/**
 * APERÇUS LÉGERS du kit réseaux : la même image que le téléchargement, réduite en WebP pour l'affichage dans
 * l'espace (« Mes supports », « Mon kit réseaux ») et dans la console. Le téléchargement, lui, reste le PNG à la
 * taille exacte du réseau.
 *
 * Une couverture Facebook de 1640 × 924 en PNG pèse plusieurs centaines de Ko ; son aperçu, réduit à
 * `LARGEUR_APERCU_KIT` pixels de large, en pèse quelques dizaines.
 */
import "server-only";

import sharp from "sharp";

import { LARGEUR_APERCU_KIT } from "./miniatures";

export { LARGEUR_APERCU_KIT, dimensionsApercu } from "./miniatures";

/** PNG (ou SVG) d'un visuel → WebP réduit. */
export async function apercuWebp(octets: Buffer, largeur: number): Promise<Buffer> {
  return sharp(octets)
    .resize({ width: Math.min(largeur, LARGEUR_APERCU_KIT), withoutEnlargement: true })
    .webp({ quality: 74 })
    .toBuffer();
}
