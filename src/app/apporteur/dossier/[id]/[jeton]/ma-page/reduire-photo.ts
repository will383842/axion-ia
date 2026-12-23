// Réduction d'une photo dans le navigateur avant l'envoi (partagée par la v1 et la v2 de « Ma page web »).
// N'importe rien : le poids du paquet client de la route compte.

/** Côté long de la photo réduite : un portrait 1024 × 1280 passe sans agrandissement. */
export const COTE_MAX = 2048;
/** Poids maximal accepté par le serveur pour une photo de questionnaire. */
export const OCTETS_MAX = 5 * 1024 * 1024;

/** Côté minimum (px) exigé par le serveur ; le recadrage sort au moins en 400 × 500. */
export const PHOTO_COTE_MIN = 400;
/** Largeur maximale (px) d'une photo recadrée (sortie 4:5, donc 1600 × 2000). */
export const LARGEUR_CADRE_MAX = 1600;

/** Zone choisie, en fractions de l'image (0 à 1) : coin haut-gauche `x`, `y`, largeur `l`, hauteur `h`. */
export type Cadre = { x: number; y: number; l: number; h: number };

/** Taille de sortie EXACTEMENT 4:5 (largeur multiple de 4) ; `agrandi` si la zone est plus petite que le minimum. */
export function dimensionsSortie(largeurZone: number): {
  largeur: number;
  hauteur: number;
  agrandi: boolean;
} {
  const brute = Math.min(LARGEUR_CADRE_MAX, Math.round(largeurZone));
  const largeur = Math.max(PHOTO_COTE_MIN, brute - (brute % 4));
  return { largeur, hauteur: (largeur * 5) / 4, agrandi: brute < PHOTO_COTE_MIN };
}

/** Réduit la photo (côté long 2048 px, JPEG) ; sans `cadre`, en cas d'échec, garde l'original s'il passe la limite.
 *  Avec `cadre`, ne garde que cette zone et sort en 4:5 exact ; en cas d'échec, rend `null` (jamais l'original :
 *  il garde l'EXIF, GPS compris). Rend aussi les dimensions décodées (un seul décodage). */
export async function reduireAvecDimensions(
  f: File,
  cadre?: Cadre,
): Promise<{ fichier: File | null; l: number; h: number }> {
  let dims = { l: 0, h: 0 };
  try {
    const img = await createImageBitmap(f, { imageOrientation: "from-image" });
    try {
      dims = { l: img.width, h: img.height };
      const c = document.createElement("canvas");
      let zone = { sx: 0, sy: 0, sw: img.width, sh: img.height };
      if (cadre) {
        const d = dimensionsSortie(cadre.l * img.width);
        c.width = d.largeur;
        c.height = d.hauteur;
        zone = {
          sx: cadre.x * img.width,
          sy: cadre.y * img.height,
          sw: cadre.l * img.width,
          sh: cadre.h * img.height,
        };
      } else {
        const k = Math.min(1, COTE_MAX / Math.max(img.width, img.height));
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
      }
      const ctx = c.getContext("2d");
      if (ctx) {
        // Fond blanc : un PNG transparent deviendrait noir en JPEG.
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, zone.sx, zone.sy, zone.sw, zone.sh, 0, 0, c.width, c.height);
      }
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
      if (blob && blob.size > 0)
        return { fichier: new File([blob], "photo.jpg", { type: "image/jpeg" }), ...dims };
    } finally {
      img.close?.();
    }
  } catch {
    /* navigateur sans réduction */
  }
  if (cadre) return { fichier: null, ...dims };
  // L'original part tel quel s'il est assez léger.
  return { fichier: f.size <= OCTETS_MAX ? f : null, ...dims };
}

export async function reduire(f: File, cadre?: Cadre): Promise<File | null> {
  return (await reduireAvecDimensions(f, cadre)).fichier;
}
