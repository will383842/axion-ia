import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

export interface PoliceSatori {
  name: string;
  data: Buffer;
  weight: 400 | 500 | 700 | 800;
  style: "normal" | "italic";
}

/**
 * Largeur moyenne d'un glyphe, en fraction de la taille (em), mesurée une fois dans les `hmtx` des TTF sur un
 * texte français représentatif, puis majorée de 6 % de marge. Figée : `ajusterTaille` reste pure.
 * Manrope 800 : pas de mesure (le fichier n'est pas dans `public/fonts`, plan E5), Bold + 0,015.
 */
export const LARGEURS_MOYENNES = {
  "manrope-500": 0.484,
  "manrope-700": 0.504,
  "manrope-800": 0.52,
  "fraunces-italique": 0.464,
} as const;
export type ClePolice = keyof typeof LARGEURS_MOYENNES;

let memo: Promise<PoliceSatori[]> | null = null;

const lire = (nom: string) => readFile(join(process.cwd(), "public", "fonts", nom));

/**
 * Manrope 500/700/800 et Fraunces Italique, lus une fois. Manrope ExtraBold (800) manque encore au dépôt
 * (plan E5) : en son absence, le 700 sert de 800 (noté dans la PR).
 */
export function chargerPolices(): Promise<PoliceSatori[]> {
  memo ??= (async () => {
    const [m500, m700, fraunces] = await Promise.all([
      lire("Manrope-Medium.ttf"),
      lire("Manrope-Bold.ttf"),
      lire("Fraunces-Italic.ttf"),
    ]);
    const m800 = await lire("Manrope-ExtraBold.ttf").catch(() => m700);
    return [
      { name: "Manrope", data: m500, weight: 500, style: "normal" },
      { name: "Manrope", data: m700, weight: 700, style: "normal" },
      { name: "Manrope", data: m800, weight: 800, style: "normal" },
      { name: "Fraunces", data: fraunces, weight: 400, style: "italic" },
    ] satisfies PoliceSatori[];
  })();
  return memo;
}
