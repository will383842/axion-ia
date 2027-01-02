import "server-only";

/**
 * Pose le nom, le téléphone et le QR sur la dernière page du fond. Les autres pages ne sont ni redessinées ni
 * recompressées : leurs flux sont recopiés tels quels. Chargé par la route PDF seulement (pdf-lib).
 */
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
import { choisirPoliceNom } from "../police-nom/choisir";

const MM = 72 / 25.4;
const couleur = (hex: string): RGB => {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** Le coin haut gauche de la page (points) : la boîte ne commence pas toujours en (0, 0). */
function origine(page: PDFPage): { x: number; haut: number } {
  const b = page.getMediaBox();
  return { x: b.x, haut: b.y + b.height };
}

/**
 * Une seule ligne, à gauche, posée sur sa ligne de base. Trop longue, son corps est réduit ; elle n'est
 * jamais coupée. La police est intégrée entière : le découpage de fontkit peut perdre des signes.
 */
async function ecrire(
  page: PDFPage,
  saisi: string,
  zone: (typeof ZONES)["nom" | "telephone"],
  decalage: number,
): Promise<void> {
  const choix = await choisirPoliceNom(saisi, zone.graisse);
  if (!choix.nom) return;
  const police: PDFFont = await page.doc.embedFont(choix.police);
  const largeur = police.widthOfTextAtSize(choix.nom, zone.corpsPt);
  const o = origine(page);
  page.drawText(choix.nom, {
    x: o.x + (zone.x + decalage) * MM,
    y: o.haut - (zone.base + decalage) * MM,
    size: Math.min(zone.corpsPt, (zone.corpsPt * zone.largeur * MM) / largeur),
    font: police,
    color: couleur(zone.couleur),
  });
}

/**
 * Le QR, dans la carte blanche déjà imprimée. Zone calme : un module dans le carré (comme sur les flyers),
 * plus les 3 mm de la carte. Le blanc dessiné ici ne dépasse jamais le carré.
 */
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

/** Lève si le fond est illisible ou n'a pas le nombre de pages attendu. */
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
  const page = doc.getPage(PAGES_CATALOGUE - 1);
  const decalage = DECALAGE_MM[sortie];
  await ecrire(page, modele.nom, ZONES.nom, decalage);
  if (modele.telephone) await ecrire(page, modele.telephone, ZONES.telephone, decalage);
  dessinerQr(page, modele.urlQr, decalage);
  return doc.save({ updateFieldAppearances: false });
}
