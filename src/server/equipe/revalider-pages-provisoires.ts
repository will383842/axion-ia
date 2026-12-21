import "server-only";
import { revalidatePath } from "next/cache";

import { cheminsPagesProvisoires } from "@/lib/equipe/pages-provisoires-chemins";
import { expirerCarteCollaborateurs } from "@/lib/equipe/revalider";
import { revalidateAndPurge } from "@/server/cache/revalidate-and-purge";

/**
 * Bascule d'un interrupteur de page provisoire DEPUIS NEXT (console) : expire la carte, revalide l'accueil,
 * `/fr/equipe`, chaque page provisoire en ligne et les pages de sa zone, puis purge Cloudflare URL par URL.
 * Ne lève jamais : une panne de cache n'annule pas la bascule déjà écrite et tracée ; elle est journalisée
 * (compteurs seulement, aucune donnée personnelle). Rend `true` si tout est passé.
 */
export async function revaliderPagesProvisoiresDansNext(): Promise<boolean> {
  expirerCarteCollaborateurs();
  try {
    const { chemins, nombre, listeLisible } = await cheminsPagesProvisoires();
    const res = await revalidateAndPurge(chemins, revalidatePath, "equipe-provisoire-bascule");
    if (!listeLisible || res.urlsEcartees > 0) {
      console.error(
        JSON.stringify({
          event: "equipe_provisoire_bascule_cache_partiel",
          listeLisible,
          pages: nombre,
          urlsEcartees: res.urlsEcartees,
        }),
      );
    }
    return listeLisible;
  } catch {
    console.error(JSON.stringify({ event: "equipe_provisoire_bascule_cache_echec" }));
    return false;
  }
}
