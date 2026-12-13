import { revalidatePath, revalidateTag } from "next/cache";

import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { revalidateAndPurge, type ResultatInvalidation } from "@/server/cache/revalidate-and-purge";

import { ETIQUETTE_CARTE_COLLABORATEURS } from "./carte-etiquette";
import { cheminsPublicsFiche } from "./chemins-publics";
import { cheminsHubDuMembre } from "./hubs-type-lecture";

export { cheminsPublicsFiche };

/**
 * Invalide ce que le public voit d'une fiche : la fiche, le hub, le hub de son type (F2), le plan des
 * fiches, le plan des images, l'index des plans et les fichiers `llms`, côté origine puis côté Cloudflare
 * (URL par URL, jamais de purge globale).
 * À appeler après toute publication, tout retrait, tout interrupteur de carte et toute modification
 * d'une fiche publiée : sans cela, une URL vue avant publication garde un 404 en cache 24 h et un
 * retrait ne serait pas immédiat. Le hub du type passe en tête des `extras` : le seuil de 2 fiches se
 * recalcule sans geste.
 *
 * G7 : expire aussi l'étiquette `carte-collaborateurs` (la carte affichée sur les AUTRES fiches, les hubs
 * par type, le hub), pour qu'une publication ou un retrait se voie partout d'un coup, sans attendre
 * `revalidate`. Appelée par la publication, le retrait et toute modification d'une fiche publiée.
 */
export async function revaliderFicheEquipe(
  slug: string,
  extras: ReadonlyArray<string> = [],
): Promise<ResultatInvalidation> {
  expirerCarteCollaborateurs();
  const hubs = await cheminsHubDuMembre(slug);
  return revalidateAndPurge(
    cheminsPublicsFiche(slug, [...hubs, ...extras]),
    revalidatePath,
    "equipe",
  );
}

/** Expire la carte de France des collaborateurs. Ne lève jamais : la purge des chemins doit toujours suivre. */
export function expirerCarteCollaborateurs(): void {
  try {
    revalidateTag(ETIQUETTE_CARTE_COLLABORATEURS, EXPIRATION_IMMEDIATE);
  } catch {
    // Hors contexte Next (worker, script) : rien à expirer ici.
  }
}
