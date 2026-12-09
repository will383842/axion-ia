import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

import { PALETTES_CARTE, type ClePalette, type PaletteCarte } from "../carte-visite-palettes";
import { titreKit, type AccordKit } from "./kit-reseaux-textes";
import type { PieceKit } from "./kit-reseaux-types";

/**
 * Les images du kit, fabriquées côté serveur : un SVG (formes + logo officiel, chemins recopiés tels quels,
 * jamais recolorés) rasterisé en PNG par `sharp`. Les TEXTES ne passent pas par le SVG : librsvg n'a pas de
 * police sous l'image Alpine de production, donc ils sont posés par le moteur de texte de `sharp` avec la
 * police du dépôt (`public/fonts/Manrope-Bold.ttf`), puis composés sur le fond.
 */
export const TAILLES_KIT: Readonly<Record<PieceKit, { l: number; h: number }>> = {
  "banniere-bureau": { l: 1640, h: 624 },
  "banniere-mobile": { l: 1080, h: 608 },
  "photo-profil": { l: 800, h: 800 },
};

export interface IdentiteKit {
  prenom: string;
  nom: string;
}

const POLICE = join(process.cwd(), "public", "fonts", "Manrope-Bold.ttf");
const IVOIRE = "#faf8f3";

const echapper = (t: string): string =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Les initiales de la photo de profil : une lettre du prénom, une du nom. */
export function initialesDe(i: IdentiteKit): string {
  const a = [...i.prenom.trim()][0] ?? "";
  const b = [...i.nom.trim()][0] ?? "";
  return `${a}${b}`.toLocaleUpperCase("fr-FR");
}

interface LogoVectoriel {
  viewBox: [number, number, number, number];
  /** Les éléments `<path>` du fichier officiel, RECOPIÉS TELS QUELS (remplissage et règle `evenodd` compris). */
  chemins: string;
}

let memoLogo: LogoVectoriel | null | undefined;

/** Le logo officiel pour fond sombre, lu une fois dans `public/images/`. Illisible : images sans logo. */
function lireLogoOfficiel(): LogoVectoriel | null {
  if (memoLogo !== undefined) return memoLogo;
  try {
    const svg = readFileSync(
      join(process.cwd(), "public", "images", "axion-ia-logo-vectoriel-blanc-fond-sombre.svg"),
      "utf8",
    );
    const vb = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1]?.trim().split(/\s+/).map(Number);
    const chemins = (svg.match(/<path\b[^>]*\/?>/g) ?? []).join("");
    memoLogo =
      vb && vb.length === 4 && vb.every(Number.isFinite) && chemins
        ? { viewBox: vb as [number, number, number, number], chemins }
        : null;
  } catch {
    memoLogo = null;
  }
  return memoLogo;
}

/** Le logo officiel placé dans la boîte `x, y, largeur`. */
function logoSvg(
  logo: LogoVectoriel | null,
  x: number,
  y: number,
  largeur: number,
): { svg: string; h: number } {
  if (!logo) return { svg: "", h: 0 };
  const [vx, vy, vl, vh] = logo.viewBox;
  const e = largeur / vl;
  const chemins = logo.chemins;
  return {
    svg: `<g transform="translate(${x} ${y}) scale(${e}) translate(${-vx} ${-vy})">${chemins}</g>`,
    h: vh * e,
  };
}

async function texte(
  contenu: string,
  couleur: string,
  taille: number,
  largeur: number,
): Promise<{ input: Buffer; h: number }> {
  const brut = await sharp({
    text: {
      text: `<span foreground="${couleur}" font_size="${Math.round(taille * 1024)}">${echapper(contenu)}</span>`,
      fontfile: POLICE,
      font: "Manrope",
      rgba: true,
      width: largeur,
      dpi: 72,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { input: brut.data, h: brut.info.height };
}

function bannieresSvg(p: PaletteCarte, l: number, h: number, logo: LogoVectoriel | null): string {
  const bande = Math.round(h * 0.05);
  const lg = Math.round(l * (l > 1400 ? 0.2 : 0.3));
  const { svg } = logoSvg(logo, l - lg - Math.round(l * 0.05), Math.round(h * 0.1), lg);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}">
<rect width="${l}" height="${h}" fill="${p.nuit}"/>
<circle cx="${Math.round(l * 0.9)}" cy="${Math.round(h * 0.95)}" r="${Math.round(h * 0.55)}" fill="${p.vif}" opacity="0.45"/>
<rect y="${h - bande}" width="${l}" height="${bande}" fill="${p.vif}"/>
${svg}</svg>`;
}

function profilSvg(p: PaletteCarte, l: number, logo: LogoVectoriel | null): string {
  const c = l / 2;
  const pill = { l: Math.round(l * 0.4), h: Math.round(l * 0.11) };
  const px = Math.round(c - pill.l / 2);
  const py = Math.round(l * 0.78);
  const { svg } = logoSvg(
    logo,
    px + Math.round(pill.l * 0.12),
    py + Math.round(pill.h * 0.2),
    Math.round(pill.l * 0.76),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${l}" viewBox="0 0 ${l} ${l}">
<rect width="${l}" height="${l}" fill="${p.fond}"/>
<circle cx="${c}" cy="${c}" r="${Math.round(l * 0.47)}" fill="${p.nuit}"/>
<circle cx="${c}" cy="${c}" r="${Math.round(l * 0.47)}" fill="none" stroke="${p.vif}" stroke-width="${Math.round(l * 0.025)}"/>
<rect x="${px}" y="${py}" width="${pill.l}" height="${pill.h}" rx="${Math.round(pill.h / 2)}" fill="${p.vif}"/>
${svg}</svg>`;
}

export async function rendreKitPng(
  piece: PieceKit,
  identite: IdentiteKit,
  cle: ClePalette,
  accord: AccordKit,
): Promise<Buffer> {
  const p = PALETTES_CARTE[cle];
  const { l, h } = TAILLES_KIT[piece];
  const logo = lireLogoOfficiel();
  const nom = `${identite.prenom.trim()} ${identite.nom.trim()}`.trim();

  if (piece === "photo-profil") {
    const ini = await texte(initialesDe(identite), IVOIRE, 230, l);
    const larg = (await sharp(ini.input).metadata()).width ?? l;
    return sharp(Buffer.from(profilSvg(p, l, logo)))
      .composite([
        {
          input: ini.input,
          left: Math.max(0, Math.round((l - larg) / 2)),
          top: Math.round(l * 0.5 - ini.h / 2 - l * 0.04),
        },
      ])
      .png()
      .toBuffer();
  }

  const marge = Math.round(l * 0.06);
  const colonne = Math.round(l * (piece === "banniere-bureau" ? 0.58 : 0.86));
  const taille = piece === "banniere-bureau" ? 76 : 58;
  const nomT = await texte(nom, IVOIRE, taille, colonne);
  const roleT = await texte(titreKit(accord), p.solc, Math.round(taille * 0.5), colonne);
  const accrocheT = await texte(
    "Diagnostic IA gratuit de 45 minutes pour les dirigeants de TPE et PME",
    IVOIRE,
    Math.round(taille * 0.4),
    colonne,
  );
  const total = nomT.h + roleT.h + accrocheT.h + 36;
  const haut = Math.round(Math.max(h * 0.28, (h - total) / 2));
  return sharp(Buffer.from(bannieresSvg(p, l, h, logo)))
    .composite([
      { input: nomT.input, left: marge, top: haut },
      { input: roleT.input, left: marge, top: haut + nomT.h + 12 },
      { input: accrocheT.input, left: marge, top: haut + nomT.h + roleT.h + 36 },
    ])
    .png()
    .toBuffer();
}
