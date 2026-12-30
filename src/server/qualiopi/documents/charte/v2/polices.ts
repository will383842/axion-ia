/**
 * Charte v2 — enregistrement de Manrope 800 EN PLUS des polices de `fonts.ts` (qui reste intact).
 *
 * `fonts.ts` n'enregistre que Manrope 400, 500 et 700 ; `public/fonts/Manrope-ExtraBold.ttf` existe
 * mais n'était branchée nulle part. La v2 compose ses titres en 800. L'ajout se fait dans la MÊME
 * famille « Manrope » : une pièce ancienne, qui n'utilise que 400/500/700, résout ses graisses
 * exactement comme avant.
 *
 * Idempotent, ne jette jamais. Fichier absent : repli sur Manrope Bold (le titre reste lisible) avec
 * un avertissement, jamais un rendu en panne.
 */

import { Font } from "@react-pdf/renderer";
import fs from "node:fs";
import path from "node:path";
import {
  faireSuivreLesCaracteres,
  registerQualiopiPdfFonts,
} from "@/server/qualiopi/documents/fonts";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";

export const FICHIER_MANROPE_800 = "Manrope-ExtraBold.ttf";
export const FICHIER_MANROPE_700 = "Manrope-Bold.ttf";
export const GRAISSE_EXTRA = 800;

let enregistree = false;

function chemin(fichier: string): string | null {
  try {
    const candidat = path.join(process.cwd(), "public", "fonts", fichier);
    return fs.existsSync(candidat) ? candidat : null;
  } catch {
    return null;
  }
}

export function enregistrerPolicesV2(): void {
  if (enregistree) return;
  enregistree = true;
  registerQualiopiPdfFonts();

  const extra = chemin(FICHIER_MANROPE_800);
  const repli = extra ?? chemin(FICHIER_MANROPE_700);
  if (!repli) {
    console.warn(
      `[charte-v2-polices] ${FICHIER_MANROPE_800} et ${FICHIER_MANROPE_700} introuvables dans public/fonts/ — titres en graisse par défaut.`,
    );
    return;
  }
  if (!extra) {
    console.warn(
      `[charte-v2-polices] ${FICHIER_MANROPE_800} introuvable — repli sur ${FICHIER_MANROPE_700} pour la graisse 800.`,
    );
  }
  try {
    Font.register({
      family: QUALIOPI_BRAND_FONTS.sans,
      fonts: [{ src: repli, fontWeight: GRAISSE_EXTRA }],
    });
    faireSuivreLesCaracteres(QUALIOPI_BRAND_FONTS.sans);
  } catch (err) {
    console.warn("[charte-v2-polices] Font.register Manrope 800 échoué :", err);
  }
}
