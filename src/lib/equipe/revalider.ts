import { revalidatePath } from "next/cache";

import { revalidateAndPurge, type ResultatInvalidation } from "@/server/cache/revalidate-and-purge";

import { cheminsPublicsFiche } from "./chemins-publics";

export { cheminsPublicsFiche };

/**
 * Invalide ce que le public voit d'une fiche : la fiche, le hub, le plan des fiches, le plan des
 * images, l'index des plans et les fichiers `llms`, côté origine puis côté Cloudflare (URL par URL,
 * jamais de purge globale).
 * À appeler après toute publication, tout retrait, tout interrupteur de carte et toute modification
 * d'une fiche publiée : sans cela, une URL vue avant publication garde un 404 en cache 24 h et un
 * retrait ne serait pas immédiat.
 */
export async function revaliderFicheEquipe(
  slug: string,
  extras: ReadonlyArray<string> = [],
): Promise<ResultatInvalidation> {
  return revalidateAndPurge(cheminsPublicsFiche(slug, extras), revalidatePath, "equipe");
}
