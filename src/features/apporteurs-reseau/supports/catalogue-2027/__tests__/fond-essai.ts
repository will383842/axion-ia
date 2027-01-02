// Un faux catalogue FABRIQUÉ pour les essais : 16 pages A4 (ou 216 × 303 mm pour l'imprimeur), jamais le vrai.
import { randomBytes } from "node:crypto";

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import sharp from "sharp";

const MM = 72 / 25.4;

export interface OptionsFond {
  readonly pages?: number;
  readonly imprimeur?: boolean;
  /** Poids visé : des images de bruit (incompressibles) sont posées sur les pages 1 à 15. */
  readonly poidsOctets?: number;
}

export async function fabriquerFond(o: OptionsFond = {}): Promise<Buffer> {
  const pages = o.pages ?? 16;
  const doc = await PDFDocument.create();
  const police = await doc.embedFont(StandardFonts.Helvetica);
  const [l, h] = o.imprimeur ? [216 * MM, 303 * MM] : [595.28, 841.89];
  const d = o.imprimeur ? 3 : 0;
  // Bruit en JPEG de qualité maximale : environ 1,2 octet par pixel et par canal.
  const parPage = o.poidsOctets ? Math.round(o.poidsOctets / (pages - 1)) : 0;
  const cote = parPage ? Math.round(Math.sqrt(parPage / 3.0)) : 0;
  for (let n = 1; n <= pages; n++) {
    const p = doc.addPage([l, h]);
    if (n < pages) {
      p.drawText(`Page ${n} du faux catalogue`, { x: 50, y: 400, size: 20, font: police });
      if (cote) {
        const jpg = await sharp(randomBytes(cote * cote * 3), {
          raw: { width: cote, height: cote, channels: 3 },
        })
          .jpeg({ quality: 100, chromaSubsampling: "4:4:4" })
          .toBuffer();
        p.drawImage(await doc.embedJpg(jpg), { x: 50, y: 500, width: 200, height: 200 });
      }
    } else {
      // Dernière page : fond sombre et carte blanche du QR (3 mm autour du QR), comme l'imprimé.
      p.drawRectangle({ x: 0, y: 0, width: l, height: h, color: rgb(0.45, 0.2, 0.15) });
      p.drawRectangle({
        x: (16 + d) * MM,
        y: h - (167.41 + d) * MM,
        width: 58 * MM,
        height: 58 * MM,
        color: rgb(1, 1, 1),
      });
    }
  }
  return Buffer.from(await doc.save());
}
