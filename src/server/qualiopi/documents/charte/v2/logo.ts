/**
 * Charte v2 — logos officiels (les deux rectangles de #3911, jamais d'autre).
 *
 * Lus sur disque une fois, rendus à `@react-pdf/renderer` sous forme de tampon. ⚠️ `public/` n'est PAS
 * copié en entier dans l'image du worker (`Dockerfile.worker` ne copie que `public/fonts`) : un
 * fichier absent rend `null` et les composants retombent sur le nom « Axion-IA.com » écrit en
 * Manrope 800, sans jamais lever d'erreur. La PR de bascule devra faire copier ces deux fichiers.
 */

import fs from "node:fs";
import path from "node:path";

export type VarianteLogo = "clair" | "sombre";

/** Fichier officiel de chaque variante, relatif à `public/`. « clair » = pour fond clair. */
export const FICHIERS_LOGO: Readonly<Record<VarianteLogo, string>> = {
  clair: "logo-axion-ia-rectangle-clair.png",
  sombre: "logo-axion-ia-rectangle-sombre.png",
};

/** Proportions réelles des fichiers (largeur / hauteur), mesurées sur les PNG officiels. */
export const PROPORTION_LOGO: Readonly<Record<VarianteLogo, number>> = {
  clair: 1257 / 533,
  sombre: 1276 / 541,
};

export interface LogoPdf {
  readonly src: { readonly data: Buffer; readonly format: "png" };
  /** Largeur / hauteur. */
  readonly proportion: number;
}

const cache = new Map<VarianteLogo, LogoPdf | null>();

/** Le logo prêt pour `<Image src={logo.src} />`, ou `null` s'il est introuvable. Ne jette jamais. */
export function lireLogo(variante: VarianteLogo): LogoPdf | null {
  if (cache.has(variante)) return cache.get(variante) ?? null;
  let logo: LogoPdf | null = null;
  try {
    const chemin = path.join(process.cwd(), "public", FICHIERS_LOGO[variante]);
    if (fs.existsSync(chemin)) {
      logo = {
        src: { data: fs.readFileSync(chemin), format: "png" },
        proportion: PROPORTION_LOGO[variante],
      };
    }
  } catch {
    logo = null;
  }
  // Un échec n'est pas mémorisé : un fichier qui apparaît ensuite sera relu.
  if (logo) cache.set(variante, logo);
  return logo;
}
