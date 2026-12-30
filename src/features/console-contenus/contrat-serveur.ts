// CONTRAT SERVEUR de la console contenus v2 : pages, actions serveur et Server Components seulement.
// Les composants CLIENT importent `contrat.ts` (pur) ; jamais ce fichier.

import "server-only";
import { revalidateTag } from "next/cache";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { ETIQUETTE_COMPTEURS } from "./compteurs-donnees";

export { lireCalendrier, lireSansDate } from "./calendrier-io";
export { compterARelire, compterMenu } from "./compteurs";
export { Cadre } from "./Cadre";

/** À appeler après toute écriture de la console : les pastilles du menu se recalculent aussitôt. */
export function rafraichirCompteurs(): void {
  revalidateTag(ETIQUETTE_COMPTEURS, EXPIRATION_IMMEDIATE);
}
