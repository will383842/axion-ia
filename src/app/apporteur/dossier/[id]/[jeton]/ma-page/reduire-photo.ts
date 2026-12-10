// Réduction d'une photo dans le navigateur avant l'envoi (partagée par la v1 et la v2 de « Ma page web »).
// N'importe rien : le poids du paquet client de la route compte.

/** Côté long de la photo réduite : un portrait 1024 × 1280 passe sans agrandissement. */
export const COTE_MAX = 2048;
/** Poids maximal accepté par le serveur pour une photo de questionnaire. */
export const OCTETS_MAX = 5 * 1024 * 1024;

/** Réduit la photo (côté long 2048 px, JPEG) ; en cas d'échec, garde l'original s'il passe la limite. */
export async function reduire(f: File): Promise<File | null> {
  try {
    const img = await createImageBitmap(f, { imageOrientation: "from-image" });
    const k = Math.min(1, COTE_MAX / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const ctx = c.getContext("2d");
    if (ctx) {
      // Fond blanc : un PNG transparent deviendrait noir en JPEG.
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
    }
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    if (blob && blob.size > 0) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    /* navigateur sans réduction : l'original part tel quel s'il est assez léger */
  }
  return f.size <= OCTETS_MAX ? f : null;
}
