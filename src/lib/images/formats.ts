/**
 * Formats d'image et géométrie du cadre.
 *
 * Canevas partagé : 1200 × 675 (`og-format.ts`), avec zone sûre 1200 × 630 centrée (certaines
 * plateformes rognent à 1200 × 630) et zone de texte 1100 × 560 dans cette zone sûre.
 * Formats réseaux : charte § 13.5.
 *
 * Module SANS import d'environnement : seule dépendance, `og-format.ts` (lui-même sans import).
 */
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "../og-format";

export interface Rect {
  x: number;
  y: number;
  l: number;
  h: number;
}

export const CANEVAS_PARTAGE = { l: OG_IMAGE_LARGEUR, h: OG_IMAGE_HAUTEUR } as const;
/** Zone sûre : ce qui reste visible si la plateforme rogne en 1200 × 630. */
export const ZONE_SURE: Rect = { x: 0, y: 22, l: 1200, h: 630 };
/** Zone de texte : tout texte et le logo y tiennent. */
export const ZONE_TEXTE: Rect = { x: 50, y: 52, l: 1100, h: 560 };
/** Zone visuelle du canevas partagé : 510 × 675 = 42,5 % de la surface. */
export const ZONE_VISUELLE: Rect = { x: 690, y: 0, l: 510, h: 675 };
/** Part minimale de la surface occupée par le visuel (jamais de texte seul). */
export const PART_VISUELLE_MIN = 0.35;

export const FORMATS = {
  partage: { l: 1200, h: 675 },
  carre: { l: 1080, h: 1080 },
  /** 4:3 : image d'article pour le JSON-LD (Google Article demande 16:9, 4:3 et 1:1). */
  classique43: { l: 1200, h: 900 },
  portrait45: { l: 1080, h: 1350 },
  story: { l: 1080, h: 1920 },
  epingle: { l: 1000, h: 1500 },
  miniature: { l: 1280, h: 720 },
} as const;
export type NomFormat = keyof typeof FORMATS;
export const NOMS_FORMATS = Object.keys(FORMATS) as NomFormat[];

/** Dimensions du logo officiel (viewBox 1229 × 521). */
export const RATIO_LOGO = 1229 / 521;

export interface Geometrie {
  nom: NomFormat;
  l: number;
  h: number;
  /** Échelle par rapport au canevas partagé (largeur / 1200). */
  e: number;
  paysage: boolean;
  logo: Rect;
  /** Colonne de texte (sous le logo, avec un vide égal à sa hauteur). */
  texte: Rect;
  visuel: Rect;
}

/** Géométrie du cadre pour un format. Le logo est TOUJOURS en haut à gauche. */
export function geometrie(nom: NomFormat): Geometrie {
  const { l, h } = FORMATS[nom];
  const e = l / 1200;
  const paysage = l > h;
  const marge = Math.round(50 * e);
  const haut = nom === "story" ? 250 : Math.round(52 * e);
  const hLogo = Math.round(72 * e);
  const logo: Rect = { x: marge, y: haut, l: Math.round(hLogo * RATIO_LOGO), h: hLogo };
  const yTexte = haut + hLogo * 2; // zone de protection : un vide égal à la hauteur du logo (§ 3)
  if (paysage) {
    const xVisuel = Math.round(690 * e);
    const bas = Math.round(612 * e);
    return {
      nom,
      l,
      h,
      e,
      paysage,
      logo,
      texte: { x: marge, y: yTexte, l: Math.round(560 * e), h: bas - yTexte },
      visuel: { x: xVisuel, y: 0, l: l - xVisuel, h },
    };
  }
  const hVisuel = Math.round(h * 0.45);
  const yVisuel = h - hVisuel;
  return {
    nom,
    l,
    h,
    e,
    paysage,
    logo,
    texte: { x: marge, y: yTexte, l: l - 2 * marge, h: yVisuel - Math.round(22 * e) - yTexte },
    visuel: { x: 0, y: yVisuel, l, h: hVisuel },
  };
}

/** Part de la surface occupée par le visuel. */
export function partVisuelle(g: Geometrie): number {
  return (g.visuel.l * g.visuel.h) / (g.l * g.h);
}
