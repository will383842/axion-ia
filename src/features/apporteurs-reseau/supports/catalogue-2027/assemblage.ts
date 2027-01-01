import "server-only";

/**
 * Pose le nom, le téléphone et le QR sur la page 48 du fond. Les pages 1 à 47 ne sont ni redessinées ni
 * recompressées : leurs flux sont recopiés tels quels. Chargé par la route PDF seulement (pdf-lib).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

import { cheminsQr } from "../flyers-2027/rendu/qr";
import {
  DECALAGE_MM,
  PAGES_CATALOGUE,
  ZONES,
  type ModeleCatalogue,
  type SortieCatalogue,
} from "./modele";
import { MANROPE_EXTRABOLD_COMPLETE_BASE64 } from "./police-complete";

const MM = 72 / 25.4;
/** Hauteur des capitales de Manrope (part du corps) : la ligne est centrée sur elles dans sa zone. */
const CAPITALES = 0.72;

const couleur = (hex: string): RGB => {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** Les signes d'un texte que la police ne sait pas dessiner. */
function manquants(police: Buffer, texte: string): string[] {
  const connus = new Set(fontkit.create(police).characterSet);
  return Array.from(texte).filter((signe) => !connus.has(signe.codePointAt(0)!));
}

/**
 * La police et le nom à écrire, sans jamais de carré : la police du dépôt si elle a tous les signes, sinon
 * la complète. Un symbole inconnu (émoji) est ôté ; une LETTRE inconnue (autre écriture) : pas de nom, plutôt
 * qu'un nom faux.
 */
async function choisirPolice(
  nom: string,
  telephone: string,
): Promise<{ police: Buffer; nom: string }> {
  const duDepot = await readFile(join(process.cwd(), "public", "fonts", "Manrope-ExtraBold.ttf"));
  if (manquants(duDepot, nom + telephone).length === 0) return { police: duDepot, nom };
  const complete = Buffer.from(MANROPE_EXTRABOLD_COMPLETE_BASE64, "base64");
  const absents = new Set(manquants(complete, nom));
  if ([...absents].some((signe) => /\p{L}/u.test(signe))) {
    console.warn("[catalogue-pdf] nom non écrit : la police ne couvre pas son écriture");
    return { police: complete, nom: "" };
  }
  const ecrivable = Array.from(nom)
    .filter((signe) => !absents.has(signe))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return { police: complete, nom: ecrivable };
}

/** Le coin haut gauche de la page (points) : la boîte ne commence pas toujours en (0, 0). */
function origine(page: PDFPage): { x: number; haut: number } {
  const b = page.getMediaBox();
  return { x: b.x, haut: b.y + b.height };
}

/** Une seule ligne, à gauche : trop longue, son corps est réduit ; elle n'est jamais coupée. */
function ecrire(
  page: PDFPage,
  police: PDFFont,
  texte: string,
  zone: (typeof ZONES)["nom" | "telephone"],
  decalage: number,
): void {
  const largeur = police.widthOfTextAtSize(texte, zone.corpsPt);
  const corps = Math.min(zone.corpsPt, (zone.corpsPt * zone.largeur * MM) / largeur);
  const o = origine(page);
  page.drawText(texte, {
    x: o.x + (zone.x + decalage) * MM,
    y:
      o.haut -
      (zone.y + decalage + zone.hauteur) * MM +
      (zone.hauteur * MM - corps * CAPITALES) / 2,
    size: corps,
    font: police,
    color: couleur(zone.couleur),
  });
}

/** Le QR, dans le carré blanc déjà imprimé (zone calme d'un module comprise, comme sur les flyers). */
function dessinerQr(page: PDFPage, url: string, decalage: number): void {
  const { x, y, cote, couleur: encre } = ZONES.qr;
  const o = origine(page);
  const gauche = o.x + (x + decalage) * MM;
  const haut = o.haut - (y + decalage) * MM;
  page.drawRectangle({
    x: gauche,
    y: haut - cote * MM,
    width: cote * MM,
    height: cote * MM,
    color: rgb(1, 1, 1),
  });
  for (const r of cheminsQr(url, cote)) {
    page.drawRectangle({
      x: gauche + r.x * MM,
      y: haut - (r.y + r.h) * MM,
      width: r.l * MM,
      height: r.h * MM,
      color: couleur(encre),
    });
  }
}

/** Lève si le fond est illisible ou n'a pas 48 pages. */
export async function assemblerCatalogue(
  fond: Uint8Array,
  modele: ModeleCatalogue,
  sortie: SortieCatalogue,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(fond, { updateMetadata: false });
  if (doc.getPageCount() !== PAGES_CATALOGUE) {
    throw new Error(`catalogue : ${doc.getPageCount()} pages au lieu de ${PAGES_CATALOGUE}`);
  }
  doc.registerFontkit(fontkit);
  // NFC : un accent saisi à part (« e » puis U+0301) redevient une seule lettre.
  const telephone = (modele.telephone ?? "").normalize("NFC");
  const choix = await choisirPolice(modele.nom.normalize("NFC"), telephone);
  // Police entière (pas de découpage à l'intégration) : le découpage de fontkit peut perdre des signes.
  const police = await doc.embedFont(choix.police);
  const page = doc.getPage(PAGES_CATALOGUE - 1);
  const decalage = DECALAGE_MM[sortie];
  if (choix.nom) ecrire(page, police, choix.nom, ZONES.nom, decalage);
  if (telephone) ecrire(page, police, telephone, ZONES.telephone, decalage);
  dessinerQr(page, modele.urlQr, decalage);
  return doc.save({ updateFieldAppearances: false });
}
