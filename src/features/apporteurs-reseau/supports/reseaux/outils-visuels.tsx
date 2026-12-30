/**
 * Les visuels de publication de « Mes outils », dessinés par le MÊME moteur que le kit réseaux (mêmes polices,
 * mêmes fonds, même logo, couleurs de la charte). Identiques pour tous : aucun nom ne les traverse.
 */
import "server-only";

import satori from "satori";
import sharp from "sharp";

import { MENTION_VISUEL } from "../../outils-communication";
import { CLE_LOGO, CLE_STORY, THEMES_OUTILS, type ThemeOutil } from "../outils-guide";
import { CHOIX_COULEURS, type CleCouleurs } from "./couleurs";
import {
  FAMILLES_KIT,
  FondHeros,
  SOCLE,
  Texte,
  positionAbsolue,
  type FamilleKit,
} from "./rendu/briques";
import { RATIO_LOGO, logoOfficiel } from "./rendu/logo";
import { chargerPolices } from "./rendu/polices";

export interface ImageOutil {
  octets: Buffer;
  type: "image/png" | "image/webp";
  nomFichier: string;
}

const LARGEUR_LOGO = 1024;
const LARGEUR_APERCU = 480;

/** Les identifiants servis : les thèmes (carrés), la story et le logo. */
export const CLES_VISUELS_OUTILS: readonly string[] = [
  ...THEMES_OUTILS.map((t) => t.cle),
  CLE_STORY,
  CLE_LOGO,
];

function arbre(theme: ThemeOutil, h: number, F: FamilleKit, logo: string) {
  const story = h > 1080;
  const haut = story ? 300 : 90;
  const w = 320;
  return (
    <div style={{ display: "flex", position: "relative", width: 1080, height: h }}>
      {FondHeros(1080, h, F)}
      {/* eslint-disable-next-line @next/next/no-img-element -- image satori, pas du HTML */}
      <img
        alt=""
        src={logo}
        width={w}
        height={Math.round(w / RATIO_LOGO)}
        style={positionAbsolue(90, haut, w, Math.round(w / RATIO_LOGO))}
      />
      <div
        style={{
          ...positionAbsolue(90, haut + 220, 900, story ? 900 : 640),
          display: "flex",
          flexDirection: "column",
          fontFamily: "Manrope",
        }}
      >
        <div style={{ display: "flex", color: F.solaire, fontSize: 32, fontWeight: 700 }}>
          {theme.surtitre}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 30,
            color: SOCLE.ivoire,
            fontSize: 84,
            lineHeight: 1.05,
            fontWeight: 800,
          }}
        >
          {theme.titre[0]}
        </div>
        <div
          style={{
            display: "flex",
            color: F.solaire,
            fontSize: 84,
            lineHeight: 1.05,
            fontWeight: 800,
          }}
        >
          {theme.titre[1]}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 40,
            color: SOCLE.sable,
            fontSize: 36,
            lineHeight: 1.3,
            fontWeight: 500,
          }}
        >
          {theme.sousTitre}
        </div>
      </div>
      {Texte(
        90,
        h - (story ? 240 : 100),
        900,
        { fontSize: 24, fontWeight: 500, color: SOCLE.sable },
        MENTION_VISUEL,
      )}
    </div>
  );
}

/** `null` = identifiant inconnu (la route répond 404). `apercu` : WebP réduit, jamais à télécharger. */
export async function rendreVisuelOutil(
  cle: string,
  couleurs: CleCouleurs | null,
  apercu = false,
): Promise<ImageOutil | null> {
  if (!CLES_VISUELS_OUTILS.includes(cle)) return null;
  let source: Buffer;
  let largeur: number;
  if (cle === CLE_LOGO) {
    const logo = await logoOfficiel();
    source = Buffer.from(logo.slice(logo.indexOf(",") + 1), "base64");
    largeur = LARGEUR_LOGO;
  } else {
    const theme = THEMES_OUTILS.find((t) => t.cle === cle) ?? THEMES_OUTILS[0]!;
    const h = cle === CLE_STORY ? 1920 : 1080;
    const palette = CHOIX_COULEURS.find((c) => c.cle === couleurs)?.palette ?? "defaut";
    const svg = await satori(arbre(theme, h, FAMILLES_KIT[palette], await logoOfficiel()), {
      width: 1080,
      height: h,
      fonts: await chargerPolices(),
    });
    source = Buffer.from(svg);
    largeur = 1080;
  }
  const sortie = apercu ? Math.min(largeur, LARGEUR_APERCU) : largeur;
  const image = sharp(source, {
    density: cle === CLE_LOGO ? (72 * sortie) / 1229 : (72 * sortie) / largeur,
  })
    .resize({ width: sortie })
    .toColourspace("srgb");
  return apercu
    ? {
        octets: await image.webp({ quality: 74 }).toBuffer(),
        type: "image/webp",
        nomFichier: `axion-ia-${cle}.webp`,
      }
    : {
        octets: await image.png({ compressionLevel: 9 }).toBuffer(),
        type: "image/png",
        nomFichier: `axion-ia-${cle}.png`,
      };
}
