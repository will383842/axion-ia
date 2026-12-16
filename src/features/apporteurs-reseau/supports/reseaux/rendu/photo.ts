import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { racinePublique } from "@/server/equipe/photo-collaborateur";
import { JETON_PHOTO, nomDisque } from "@/server/equipe/photo-variantes";

/** Côté de la photo remise aux gabarits : la variante publique de 1024 px, sans logo incrusté. */
export const COTE_PHOTO = 1024;

/**
 * La photo publique validée du jeton, en PNG data URL (satori ne lit pas le WebP). `null` si le jeton est
 * illisible ou le fichier absent : jamais d'exception vers le rendu.
 */
export async function photoPng(jeton: string | null): Promise<string | null> {
  if (!jeton || !JETON_PHOTO.test(jeton)) return null;
  try {
    const source = await readFile(join(racinePublique(), nomDisque(jeton, 1024, "webp", false)));
    const png = await sharp(source)
      .resize(COTE_PHOTO, COTE_PHOTO, { fit: "cover", position: "attention" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}
