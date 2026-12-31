/**
 * Villes des liens vers les pages `/<offre>/par-ville/<ville>`. SERVEUR seulement.
 *
 * Source : `VILLES_PUBLIABLES_CAP`, la liste générée qui décide de l'indexation de ces pages (porte de qualité). La porte
 * exige la page des cinq offres (essai `villes-par-ville.spec.tsx`). Données lues dans `villes/core` : le barrel des
 * villes pèse 29 Mo. Comme `page-de-reference.ts`, on ne lit pas le drapeau d'exécution : une page
 * prérendue le verrait éteint au build et n'aurait aucun lien.
 */
import { FAMILLES, type FamillePrestation } from "@/components/prestation-ville-2027/contenu";
import { getVilleCore, type VilleData } from "@/content/villes/core";
import { aVille } from "@/content/villes/page-de-reference";
import {
  estCitableDansLeMaillage,
  siegeJamaisEnTeteNiSeul,
  VILLE_DU_SIEGE,
} from "@/content/villes/villes-indexees";
import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";
import { haversineKm } from "@/lib/geo-distance";

/** Nom de l'offre dans le texte d'un lien. */
export const NOM_OFFRE: Readonly<Record<FamillePrestation, string>> = {
  interventions: "Formation IA en entreprise",
  audit: "Audit IA",
  implementation: "Implémentation IA",
  "un-a-un": "Accompagnement IA du dirigeant",
  "sites-web-augmentes": "Site web avec IA",
};

const NB_VOISINES = 5;
const NB_VOISINES_MAX = 6;

const slugDe = (v: VilleData): string => v.slug;

/** Villes dont les pages par ville sont indexables, par population (le siège jamais en tête). */
export function villesIndexables(): VilleData[] {
  const villes = VILLES_PUBLIABLES_CAP.filter(estCitableDansLeMaillage)
    .map((slug) => getVilleCore(slug))
    .filter((v): v is VilleData => v !== undefined)
    .sort((a, b) => b.population - a.population || a.slug.localeCompare(b.slug));
  return siegeJamaisEnTeteNiSeul(villes, slugDe);
}

/** Les autres villes de la liste, de la plus proche à la plus éloignée (égalité : ordre des identifiants). */
function parDistance(origine: VilleData, liste: ReadonlyArray<VilleData>): VilleData[] {
  return liste
    .filter((v) => v.slug !== origine.slug)
    .map((v) => ({ v, km: haversineKm(origine.geo, v.geo) }))
    .sort((a, b) => a.km - b.km || a.v.slug.localeCompare(b.v.slug))
    .map((x) => x.v);
}

/**
 * La ville du siège n'est jamais proposée comme voisine : les pages des autres villes ne la nomment pas (essai existant
 * des pages offre et ville). Sa propre page a bien des voisines.
 */
const citable = (v: VilleData): boolean => v.slug !== VILLE_DU_SIEGE;

/**
 * Voisines de chaque ville de la liste : les 5 plus proches, puis une 6e place pour toute ville que personne ne citait
 * (chez la plus proche qui a encore de la place). Ne dépend pas de l'ordre d'entrée.
 */
export function calculerVoisines(liste: ReadonlyArray<VilleData>): Map<string, VilleData[]> {
  const stable = [...liste].sort((a, b) => a.slug.localeCompare(b.slug));
  const cibles = stable.filter(citable);
  const voisines = new Map(
    stable.map((v) => [v.slug, parDistance(v, cibles).slice(0, NB_VOISINES)]),
  );
  const citees = new Set([...voisines.values()].flat().map(slugDe));
  for (const orpheline of cibles.filter((v) => !citees.has(v.slug))) {
    const hote = parDistance(orpheline, stable).find(
      (v) => voisines.get(v.slug)!.length < NB_VOISINES_MAX,
    );
    if (hote) voisines.get(hote.slug)!.push(orpheline);
  }
  return voisines;
}

let memo: Map<string, VilleData[]> | undefined;

/** Villes proches. La liste des villes indexables est la même pour les cinq offres, les voisines aussi. */
export function villesVoisines(ville: VilleData): VilleData[] {
  memo ??= calculerVoisines(villesIndexables());
  return (
    memo.get(ville.slug) ??
    parDistance(ville, villesIndexables().filter(citable)).slice(0, NB_VOISINES)
  );
}

/** « Audit IA à Lyon » : lien vers la page de l'offre dans cette ville (chemin avec la langue). */
export function lienVille(famille: FamillePrestation, ville: VilleData) {
  return {
    href: `/fr${FAMILLES[famille].cheminVille}/${ville.slug}`,
    nom: `${NOM_OFFRE[famille]} ${aVille(ville.nameFr)}`,
  };
}
