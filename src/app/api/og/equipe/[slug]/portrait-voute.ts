// Portrait en voûte de l'image de partage (hors de `route.tsx` : Next refuse tout export qui n'est pas un handler).
import sharp from "sharp";

/** Voûte de la maquette : 340 × 540 à x752 y90, jusqu'au bas de l'image. */
export const VOUTE = { x: 752, y: 90, l: 340, h: 540 } as const;
/** Point de cadrage par défaut : celui de la fiche (`object-position: 50% 20%`). Aucun point n'est stocké par personne. */
export const CADRAGE_FICHE = { x: 50, y: 20 } as const;

// hex-ok: rendu hors Tailwind ; gris neutres de la silhouette (maquette).
const GRIS_FOND = "#d8d4cc"; // hex-ok: gris neutre, voûte sans photo
const GRIS_SILHOUETTE = "#9b968d"; // hex-ok: silhouette neutre

const borne = (v: number) => Math.min(100, Math.max(0, v));

/**
 * Portrait en voûte (haut arrondi, bas plat), PNG transparent à 2×. Recadré au point `cadrage` (en %, comme
 * `object-position` de la fiche) ; sans photo, silhouette grise neutre.
 */
export async function portraitEnVoute(
  webp: Buffer | null,
  cadrage: { x: number; y: number } = CADRAGE_FICHE,
): Promise<Buffer> {
  const k = 2;
  const l = VOUTE.l * k;
  const h = VOUTE.h * k;
  const r = l / 2;
  const masque = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><path fill="#fff" d="M0 ${h}V${r}A${r} ${r} 0 0 1 ${l} ${r}V${h}Z"/></svg>`, // hex-ok: image rendue hors Tailwind (OG)
  );
  let fond: Buffer;
  if (webp) {
    const img = sharp(webp);
    const { width = l, height = h } = await img.metadata();
    const echelle = Math.max(l / width, h / height);
    const lw = Math.max(l, Math.round(width * echelle));
    const lh = Math.max(h, Math.round(height * echelle));
    const gauche = Math.round(((lw - l) * borne(cadrage.x)) / 100);
    const haut = Math.round(((lh - h) * borne(cadrage.y)) / 100);
    fond = await sharp(webp)
      .resize(lw, lh, { fit: "fill" })
      .extract({ left: gauche, top: haut, width: l, height: h })
      .png()
      .toBuffer();
  } else {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}"><rect width="${l}" height="${h}" fill="${GRIS_FOND}"/><circle cx="${l / 2}" cy="${h * 0.38}" r="${l * 0.17}" fill="${GRIS_SILHOUETTE}"/><path d="M${l * 0.12} ${h}C${l * 0.12} ${h * 0.64} ${l * 0.3} ${h * 0.58} ${l / 2} ${h * 0.58}S${l * 0.88} ${h * 0.64} ${l * 0.88} ${h}Z" fill="${GRIS_SILHOUETTE}"/></svg>`;
    fond = await sharp(Buffer.from(svg)).png().toBuffer();
  }
  const png = await sharp(fond)
    .ensureAlpha()
    .composite([{ input: masque, blend: "dest-in" }])
    .png()
    .toBuffer();
  return png;
}
