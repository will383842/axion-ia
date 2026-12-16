import { draftMode } from "next/headers";

/**
 * Vrai quand l'admin a activé l'aperçu de la refonte (`GET /api/refonte/apercu?on=1`).
 * Repose sur `draftMode()` de Next : le cookie n'est posé que par la route réservée à l'admin.
 * Ne jette jamais : hors contexte de requête (génération statique), l'aperçu est « éteint ».
 */
export async function lireApercu(): Promise<boolean> {
  try {
    return (await draftMode()).isEnabled;
  } catch {
    return false;
  }
}
