// Un faux fond de flyer FABRIQUÉ pour les essais : aplat sombre, cartes blanches du QR (2,5 mm autour).
import { PDFDocument, rgb } from "pdf-lib";

import { FOND_PERDU_MM, type FlyerA5 } from "../modele";

const MM = 72 / 25.4;
export const CARTE_MM = 2.5;

export async function fabriquerFondA5(
  flyer: FlyerA5,
  o: { pages?: number; largeur?: number } = {},
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const l = (o.largeur ?? flyer.page.largeur) * MM;
  const h = flyer.page.hauteur * MM;
  for (let i = 0; i < (o.pages ?? flyer.faces.length); i++) {
    const p = doc.addPage([l, h]);
    p.drawRectangle({ x: 0, y: 0, width: l, height: h, color: rgb(0.45, 0.2, 0.15) });
    // Repère dans le fond perdu : il disparaît à la coupe.
    p.drawText(`fond ${i + 1}`, { x: FOND_PERDU_MM * MM + 20, y: h - 60, size: 12 });
    const qr = flyer.faces[i]?.qr;
    if (qr) {
      p.drawRectangle({
        x: (qr.x - CARTE_MM) * MM,
        y: h - (qr.haut + qr.cote + CARTE_MM) * MM,
        width: (qr.cote + 2 * CARTE_MM) * MM,
        height: (qr.cote + 2 * CARTE_MM) * MM,
        color: rgb(1, 1, 1),
      });
    }
  }
  return Buffer.from(await doc.save());
}
