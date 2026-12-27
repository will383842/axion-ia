// Lien retour des pages service × ville vers la page ville de référence.
import { isVilleIndexable, type Ville } from "@/content/villes";
import { aVille } from "@/content/villes/page-de-reference";

/**
 * Chemin (sans préfixe de langue) et ancre de la page ville, ou `null` si elle n'est pas
 * indexable : mêmes conditions que sa balise robots. Les villes retirées sont filtrées à la
 * source (`villes-retirees.ts`).
 */
export function lienPageVille(ville: Ville): { href: string; ancre: string } | null {
  if (!ville.copy || !isVilleIndexable(ville.slug)) return null;
  return {
    href: `/implantations/${ville.region}/${ville.slug}`,
    ancre: `Tout ce que nous faisons ${aVille(ville.nameFr)}`,
  };
}
