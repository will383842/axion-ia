/**
 * Lecture seule (Prisma) des entrées de la carte des requêtes :
 *  - les requêtes Google par page, lues À LA SOURCE (`GscPageRequeteJour`, top 10 par page sur
 *    28 jours) par `lireRequetesParPage` (lot C9a). La table `KeywordTracking`, copie de cette
 *    source, est gelée : plus aucune lecture ici.
 * Le plan éditorial n'est volontairement PAS lu ici : EdPublication est le
 * calendrier des posts réseaux sociaux (tags = hashtags, liens parfois
 * externes), pas une cible de requête par page. `construireCarte` accepte des
 * entrées « plan » ; une source fiable (cible par page) viendra en PR suivante.
 *
 * Historique Google incomplet (ou aucune requête) : la lecture ÉCHOUE (« indisponible ») ; elle ne
 * rend jamais une carte vide présentée comme complète, car « aucune requête connue » se lirait
 * « aucune concurrence, on peut publier ».
 * Aucune écriture, aucune migration.
 */

import { prisma } from "@/lib/prisma";
import { lireRequetesParPage } from "@/server/seo-pilotage/lecture-unique/requetes-google";
import { construireCarte, type CarteRequetes, type EntreeCarte } from "./carte-requetes";

const SITE_DEFAUT = "https://axion-ia.com";

/** Interrupteur de l'équipe éditoriale : actif seulement si exactement "true". */
export function equipeEditorialeActive(): boolean {
  return process.env.CONTENT_EQUIPE_EDITORIALE === "true";
}

export async function chargerEntreesCarte(): Promise<EntreeCarte[]> {
  const lignes = await lireRequetesParPage(prisma);
  if (lignes === null) {
    throw new Error("historique Google incomplet : carte des requêtes indisponible");
  }
  const site = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || SITE_DEFAUT).replace(/\/$/, "");
  const entrees: EntreeCarte[] = lignes
    // Route EN : le site la redirige vers le FR, elle ne possède aucune requête.
    .filter((l) => !/^\/en(?:\/|$)/i.test(l.chemin))
    .map((l) => ({
      requete: l.requete,
      url: `${site}${l.chemin}`,
      source: "gsc" as const,
      position: l.position,
      impressions: l.impressions,
    }));
  if (entrees.length === 0) {
    throw new Error("aucune requête Google sur la fenêtre : carte des requêtes indisponible");
  }
  return entrees;
}

export async function chargerCarteRequetes(): Promise<CarteRequetes> {
  return construireCarte(await chargerEntreesCarte());
}
