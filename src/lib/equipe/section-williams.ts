/**
 * Section « L'équipe d'Axion-IA.com » de la page de Williams (`/fr/equipe/williams`) : module PUR.
 *
 * Une ligne par collaboratrice ou collaborateur publié : prénom, ville (si elle est publique), lien vers sa
 * fiche. Jamais de photo, de nom de famille, d'e-mail ni de fonction. Le JSON-LD est une `ItemList` d'`@id`
 * `…/fr/equipe/williams#equipe` : aucun `worksFor`, aucun `employee` (les personnes ne sont pas des salariés).
 */
import { founderUrl } from "@/lib/brand";
import { SITE_URL } from "@/lib/site-url";
import { fichePublique } from "./regles";
import { ficheDepuisMembre, villePublique } from "./depuis-membre";
import { membresIndexablesEquipe } from "./hub";
import { villeAffichable } from "./presence";
import type { MembrePublic } from "./depuis-membre";

export interface ElementSectionEquipe {
  slug: string;
  prenom: string;
  /** Ville publique, ou `null` (ville masquée, inconnue ou non reconnue). */
  ville: string | null;
}

export const TITRE_SECTION_EQUIPE = "L'équipe d'Axion-IA.com";
export const ID_SECTION_EQUIPE = "equipe";

/** `@id` de l'ItemList : `…/fr/equipe/williams#equipe`. */
export function idListeEquipe(): string {
  return `${founderUrl()}#${ID_SECTION_EQUIPE}`;
}

/**
 * Éléments de la section, dans l'ordre reçu. La liste passe par le filtre public des fiches
 * (`membresIndexablesEquipe` : ni Williams, ni slug technique, ni fiche refusée ou au slug réécrit), puis le prénom et
 * le slug viennent de `fichePublique` (jamais de la ligne brute : pas de nom de famille).
 */
export function elementsSectionEquipe(
  membres: ReadonlyArray<MembrePublic>,
): ElementSectionEquipe[] {
  const vus = new Set<string>();
  const sortie: ElementSectionEquipe[] = [];
  for (const m of membresIndexablesEquipe(membres)) {
    const publique = fichePublique(ficheDepuisMembre(m).fiche);
    if (!publique) continue;
    const prenom = publique.nom.trim().replace(/\s+/g, " ");
    if (prenom === "" || vus.has(publique.slug)) continue;
    vus.add(publique.slug);
    sortie.push({ slug: publique.slug, prenom, ville: villeAffichable(villePublique(m)) });
  }
  return sortie;
}

/** ItemList schema.org. Sans `worksFor` ni `employee` ; chaque élément est un `ListItem` (nom = prénom, url = fiche). */
export function jsonLdListeEquipe(elements: ReadonlyArray<ElementSectionEquipe>) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": idListeEquipe(),
    name: TITRE_SECTION_EQUIPE,
    numberOfItems: elements.length,
    itemListElement: elements.map((e, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: e.prenom,
      url: `${SITE_URL}/fr/equipe/${e.slug}`,
    })),
  };
}
