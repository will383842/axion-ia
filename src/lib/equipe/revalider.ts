import { revalidatePath, revalidateTag } from "next/cache";

import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { revalidateAndPurge, type ResultatInvalidation } from "@/server/cache/revalidate-and-purge";

import { getRegionByDepartement } from "@/content/villes/core";
import { ETIQUETTE_CARTE_COLLABORATEURS } from "./carte-etiquette";
import { listPublishedMembers } from "./collaborateurs";
import {
  CHEMIN_PAGE_REJOINDRE,
  CHEMIN_PAGE_WILLIAMS,
  cheminsPublicsFiche,
} from "./chemins-publics";
import {
  cheminsFichesDuMemeType,
  cheminsHubDeCategorie,
  cheminsHubDuMembre,
} from "./hubs-type-lecture";
import { tousLesCodesDepartement } from "./departements-limitrophes";
import { drapeauDepartementsVides } from "./departements-sans-contenu";
import { cheminDepartement, cheminsZoneCollaborateur } from "./zone";

export { CHEMIN_PAGE_WILLIAMS, cheminsPublicsFiche };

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
  // Priorité de purge : la fiche, ses photos et le plan du site d'abord (RGPD : un retrait doit purger
  // l'edge), jamais noyés par les autres fiches du type (plafond de 30 URLs par appel).
  const resultat = await revalidateAndPurge(
    cheminsPublicsFiche(slug, [
      ...hubs,
      ...extras,
      // L10 : sans cela, le plan garderait 24 h un avis contraire à celui de la page de département.
      ...(drapeauDepartementsVides() ? ["/sitemap/implantations.xml"] : []),
    ]),
    revalidatePath,
    "equipe",
  );
  // Le fil d'Ariane des autres fiches du type passe de 3 à 4 niveaux (ou l'inverse) quand le hub franchit
  // le seuil : second appel, seulement à ce moment-là.
  const memeType = await cheminsFichesDuMemeType(slug);
  if (memeType.length > 0) await revaliderFichesEquipe(memeType, "equipe-meme-type");
  return resultat;
}

/**
 * Revalide (origine + edge) des fiches publiées, par lots de `TAILLE_LOT_FICHES`, sans jamais lever : à
 * appeler après un changement qui touche le niveau 3 du fil (type désactivé, adresse ou libellé du hub
 * changés, interrupteur basculé). Hors contexte Next (CLI), seule la purge de l'edge a lieu ; l'ISR de
 * 24 h reprend la main pour l'origine.
 */
export const TAILLE_LOT_FICHES = 25;
export async function revaliderFichesEquipe(
  chemins: ReadonlyArray<string>,
  contexte = "equipe-fiches-du-type",
): Promise<void> {
  for (let i = 0; i < chemins.length; i += TAILLE_LOT_FICHES) {
    try {
      await revalidateAndPurge(chemins.slice(i, i + TAILLE_LOT_FICHES), revalidatePath, contexte);
    } catch {
      // Jamais bloquant.
    }
  }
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
 * pages région, département et ville des implantations, accueil, Journée IA, carte). Le build tourne sur la base factice
 * (`stub.invalid`) : ces pages sortent pré-rendues VIDES et restaient ainsi jusqu'à `revalidate` (1 h).
 * Les chemins sont calculés ici, depuis la base réelle, pour ne jamais dériver d'une liste recopiée.
 * Les fiches individuelles ne sont pas listées (elles ne dépendent pas d'une liste vide).
 */
export async function revaliderPagesEquipeApresMiseEnLigne(): Promise<ResultatInvalidation> {
  const membres = await listPublishedMembers();
  // Après la lecture : base en panne, on n'expire rien et /fr/equipe garde sa page (pas de 500).
  expirerCarteCollaborateurs();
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
  // Le plan des pages (hubs de l'équipe ; les fiches sont dans `sitemaps/equipe.xml`) est bâti sur la base
  // factice au build puis gardé 24 h (`revalidate = 86400`) : sans cette revalidation, il reste vide jusqu'à 24 h.
  const plans = [
    "/sitemap/pages.xml",
    "/sitemaps/equipe.xml",
    "/sitemaps/images-equipe.xml",
    "/sitemap-index.xml",
    // L10 : un département qui gagne son premier collaborateur revient au plan sans attendre 24 h.
    ...(drapeauDepartementsVides() ? ["/sitemap/implantations.xml"] : []),
  ];
  const chemins = [
    "/fr/equipe",
    CHEMIN_PAGE_WILLIAMS,
    CHEMIN_PAGE_REJOINDRE,
    // La carte de France y figure aussi : nées sans carte (base factice), elles étaient ensuite recopiées par
    // Cloudflare (`s-maxage`). Avant les hubs : le plafond de purge coupe la FIN de la liste.
    "/fr",
    "/fr/journee-ia",
    ...hubs,
    ...plans,
    "/fr/implantations",
    ...zones,
    ...departements,
  ];
  return revalidateAndPurge([...new Set(chemins)], revalidatePath, "equipe-mise-en-ligne");
}
