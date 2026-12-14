import { revalidatePath, revalidateTag } from "next/cache";

import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { revalidateAndPurge, type ResultatInvalidation } from "@/server/cache/revalidate-and-purge";

import { getRegionByDepartement } from "@/content/villes/core";
import { ETIQUETTE_CARTE_COLLABORATEURS } from "./carte-etiquette";
import { listPublishedMembers } from "./collaborateurs";
import { cheminsPublicsFiche } from "./chemins-publics";
import {
  cheminsFichesDuMemeType,
  cheminsHubDeCategorie,
  cheminsHubDuMembre,
} from "./hubs-type-lecture";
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
  // Le fil d'Ariane des fiches du même type passe de 3 à 4 niveaux (ou l'inverse) quand le hub franchit le seuil.
  const memeType = await cheminsFichesDuMemeType(slug);
  return revalidateAndPurge(
    cheminsPublicsFiche(slug, [...hubs, ...memeType, ...extras]),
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
  const chemins = ["/fr/equipe", ...hubs, "/fr/implantations", ...zones, ...departements];
  return revalidateAndPurge([...new Set(chemins)], revalidatePath, "equipe-mise-en-ligne");
}
