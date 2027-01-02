import "server-only";

/**
 * Pose le nom, le téléphone et le QR sur le fond d'un flyer (sans téléphone : le nom à sa place). Le fond n'est ni redessiné ni recompressé :
 * mêmes octets pour les deux sorties, seules les boîtes de page changent. Chargé par la route PDF (pdf-lib).
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

import { cheminsQr } from "../flyers-2027/rendu/qr";
import { choisirPoliceNom } from "../police-nom/choisir";
import {
  COULEUR_QR,
  COULEUR_TEXTE,
  FOND_PERDU_MM,
  type FlyerA5,
  type ModeleFlyerA5,
  type SortieFlyerA5,
  type ZonesFace,
  type ZoneTexte,
} from "./modele";

const MM = 72 / 25.4;
/** Écart admis entre la page du fond et le format attendu. */
const TOLERANCE_MM = 0.5;

const couleur = (hex: string): RGB => {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

interface Origine {
  readonly x: number;
  readonly haut: number;
}

/** Une seule ligne : trop longue, son corps est réduit ; elle n'est jamais coupée. */
function ecrire(page: PDFPage, o: Origine, police: PDFFont, texte: string, zone: ZoneTexte): void {
  const largeur = police.widthOfTextAtSize(texte, zone.corpsPt);
  page.drawText(texte, {
    x: o.x + zone.x * MM,
    y: o.haut - zone.base * MM,
    size: Math.min(zone.corpsPt, (zone.corpsPt * zone.largeur * MM) / largeur),
    font: police,
    color: couleur(COULEUR_TEXTE),
  });
}

/** Les modules sombres seuls, sur tout le côté : la carte blanche (zone calme) est déjà dans le fond. */
function dessinerQr(page: PDFPage, o: Origine, url: string, zone: ZonesFace["qr"]): void {
  // Le traceur des flyers 2027 garde une marge d'un module dans son carré : on la retire et on étire les
  // modules sur tout le côté. Le premier module (coin du QR) donne la largeur de cette marge.
  const rects = cheminsQr(url, 1);
  const marge = Math.min(...rects.map((r) => r.x));
  const echelle = (zone.cote * MM) / (1 - 2 * marge);
  const encre = couleur(COULEUR_QR);
  for (const r of rects) {
    const dessus = (r.y - marge) * echelle;
    // Le recouvrement des lignes ne déborde pas sous la dernière.
    const h = Math.min(r.h * echelle, zone.cote * MM - dessus);
    page.drawRectangle({
      x: o.x + zone.x * MM + (r.x - marge) * echelle,
      y: o.haut - zone.haut * MM - dessus - h,
      width: r.l * echelle,
      height: h,
      color: encre,
    });
  }
}

/** Lève si le nombre de pages, leur format ou leur orientation ne sont pas ceux du gabarit. */
export function verifierFond(doc: PDFDocument, flyer: FlyerA5): void {
  const pages = doc.getPages();
  if (pages.length !== flyer.faces.length) {
    throw new Error(`flyer : ${pages.length} pages au lieu de ${flyer.faces.length}`);
  }
  for (const p of pages) {
    const { width, height } = p.getMediaBox();
    if (
      p.getRotation().angle % 360 !== 0 ||
      Math.abs(width / MM - flyer.page.largeur) > TOLERANCE_MM ||
      Math.abs(height / MM - flyer.page.hauteur) > TOLERANCE_MM
    ) {
      throw new Error(
        `flyer : page hors format (${flyer.page.largeur} × ${flyer.page.hauteur} mm)`,
      );
    }
  }
}

function poserBoites(page: PDFPage, sortie: SortieFlyerA5): void {
  const m = page.getMediaBox();
  const r = FOND_PERDU_MM * MM;
  const fini = [m.x + r, m.y + r, m.width - 2 * r, m.height - 2 * r] as const;
  const [x, y, l, h] = sortie === "imprimeur" ? [m.x, m.y, m.width, m.height] : fini;
  page.setMediaBox(x, y, l, h);
  page.setCropBox(x, y, l, h);
  page.setBleedBox(x, y, l, h);
  page.setTrimBox(...fini);
}

/**
 * Lève si le fond est illisible ou n'a pas le bon format, ou s'il n'y a ni téléphone ni nom écrivable.
 * Sans téléphone, le nom prend sa place (zone, ligne de base, 800) et la zone du nom reste vide.
 */
export async function assemblerFlyerA5(
  flyer: FlyerA5,
  fond: Uint8Array,
  modele: ModeleFlyerA5,
  sortie: SortieFlyerA5,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(fond, { updateMetadata: false });
  verifierFond(doc, flyer);
  doc.registerFontkit(fontkit);
  const sansTelephone = !modele.telephone;
  // La « grande » ligne (zone du téléphone) : le téléphone, à défaut le nom.
  const grand = await choisirPoliceNom(modele.telephone || modele.nom, 800);
  if (sansTelephone && !grand.nom) throw new Error("flyer : ni téléphone ni nom à écrire");
  const petit = sansTelephone ? null : await choisirPoliceNom(modele.nom, 700);
  // Polices entières : le découpage de fontkit peut perdre des signes.
  const policeNom = petit && (await doc.embedFont(petit.police));
  const policeGrande = await doc.embedFont(grand.police);
  doc.getPages().forEach((page, i) => {
    const zones = flyer.faces[i];
    if (zones) {
      const m = page.getMediaBox();
      const o: Origine = { x: m.x, haut: m.y + m.height };
      if (petit?.nom && policeNom) ecrire(page, o, policeNom, petit.nom, zones.nom);
      ecrire(page, o, policeGrande, grand.nom, zones.telephone);
      dessinerQr(page, o, modele.urlQr, zones.qr);
    }
    poserBoites(page, sortie);
  });
  return doc.save({ updateFieldAppearances: false });
}
