/** Plafond de poids des entrées du CRM, sur le modèle de la route DocuSeal. */

/** Très large : un message légitime pèse moins de 2 Ko. */
export const POIDS_MAX_CORPS_CRM = 64 * 1024;

/** Lit le corps en flux ; `null` dès que le plafond est dépassé (on arrête de lire). */
export async function lireCorpsCrm(req: Request): Promise<string | null> {
  const annonce = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(annonce) && annonce > POIDS_MAX_CORPS_CRM) return null;
  if (!req.body) return "";
  const lecteur = req.body.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > POIDS_MAX_CORPS_CRM) {
      await lecteur.cancel().catch(() => {});
      return null;
    }
    morceaux.push(value);
  }
  // Même décodage que `req.text()` : la chaîne signée ne change pas.
  return new TextDecoder().decode(Buffer.concat(morceaux));
}
