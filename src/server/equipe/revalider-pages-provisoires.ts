import "server-only";
import { revalidatePath } from "next/cache";

import { cheminsPagesProvisoires } from "@/lib/equipe/pages-provisoires-chemins";
import { TAILLE_LOT_FICHES, expirerCarteCollaborateurs } from "@/lib/equipe/revalider";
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
    // Dédoublonné, puis par lots de 25 : `revalidateAndPurge` plafonne à 30 URL par appel et écarterait le
    // reste. Un `try` par lot : un lot en échec n'arrête pas les suivants.
    const uniques = [...new Set(chemins)];
    let urlsEcartees = 0;
    let lotsEnEchec = 0;
    for (let i = 0; i < uniques.length; i += TAILLE_LOT_FICHES) {
      try {
        const res = await revalidateAndPurge(
          uniques.slice(i, i + TAILLE_LOT_FICHES),
          revalidatePath,
          "equipe-provisoire-bascule",
        );
        urlsEcartees += res.urlsEcartees;
        // `purgerEdge` ne lève jamais : une panne Cloudflare se lit dans un retour vide, edge configuré.
        if (res.edgeConfigure && res.urlsPurgees.length === 0) lotsEnEchec += 1;
      } catch {
        lotsEnEchec += 1;
      }
    }
    if (!listeLisible || urlsEcartees > 0 || lotsEnEchec > 0) {
      console.error(
        JSON.stringify({
          event: "equipe_provisoire_bascule_cache_partiel",
          listeLisible,
          pages: nombre,
          urlsEcartees,
          lotsEnEchec,
        }),
      );
    }
    return listeLisible;
  } catch {
    console.error(JSON.stringify({ event: "equipe_provisoire_bascule_cache_echec" }));
    return false;
  }
}
