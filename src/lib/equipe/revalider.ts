import { revalidatePath, revalidateTag } from "next/cache";

import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { revalidateAndPurge, type ResultatInvalidation } from "@/server/cache/revalidate-and-purge";

import { getRegionByDepartement } from "@/content/villes/core";
import { ETIQUETTE_CARTE_COLLABORATEURS } from "./carte-etiquette";
import { listPublishedMembers } from "./collaborateurs";
import { cheminsPublicsFiche } from "./chemins-publics";
import { cheminsHubDeCategorie, cheminsHubDuMembre } from "./hubs-type-lecture";
import { tousLesCodesDepartement } from "./departements-limitrophes";
import { cheminDepartement, cheminsZoneCollaborateur } from "./zone";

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

/**
 * Après une mise en ligne : revalide TOUT ce qui liste des collaborateurs (liste `/fr/equipe`, hubs par type,
 * pages région, département et ville des implantations, carte). Le build tourne sur la base factice
 * (`stub.invalid`) : ces pages sortent pré-rendues VIDES et restaient ainsi jusqu'à `revalidate` (1 h).
 * Les chemins sont calculés ici, depuis la base réelle, pour ne jamais dériver d'une liste recopiée.
 * Les fiches individuelles ne sont pas listées (elles ne dépendent pas d'une liste vide).
 */
export async function revaliderPagesEquipeApresMiseEnLigne(): Promise<ResultatInvalidation> {
  expirerCarteCollaborateurs();
  const membres = await listPublishedMembers();
  const categories = [...new Set(membres.map((m) => m.category))];
  const hubs = (await Promise.all(categories.map((c) => cheminsHubDeCategorie(c)))).flat();
  const zones = membres.flatMap((m) => cheminsZoneCollaborateur(m));
  // Un département de moins de 3 collaborateurs affiche les limitrophes puis la région : on revalide donc
  // TOUS les départements, après les zones (priorité de purge à /fr/equipe et aux hubs).
  const departements = tousLesCodesDepartement().flatMap((code) => {
    const region = getRegionByDepartement(code);
    return region ? [cheminDepartement(region.slug, code)] : [];
  });
  // Plans du site JUSTE APRÈS /fr/equipe et les hubs : la liste complète (zones, puis les 101 départements)
  // dépasse toujours `MAX_URLS_PAR_PURGE` (30) et le plafond coupe la FIN. Mis en dernier, les plans sautaient
  // donc toujours de la purge Cloudflare. Ce sont les zones et départements qui, au besoin, sont écartés.
  // Le plan des pages est bâti sur la base factice au build puis gardé 24 h (`revalidate = 86400`) : sans cette
  // revalidation, les fiches publiées en sont absentes jusqu'à 24 h après chaque mise en ligne.
  const plans = ["/sitemap/pages.xml", "/sitemaps/images-equipe.xml", "/sitemap-index.xml"];
  const chemins = ["/fr/equipe", ...hubs, ...plans, "/fr/implantations", ...zones, ...departements];
  return revalidateAndPurge([...new Set(chemins)], revalidatePath, "equipe-mise-en-ligne");
}
