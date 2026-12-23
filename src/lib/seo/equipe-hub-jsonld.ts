/**
 * JSON-LD du hub `/fr/equipe` : CollectionPage + ItemList + BreadcrumbList + FAQPage,
 * à passer ensemble à `<JsonLdGraph>`.
 *
 * Les personnes sont RÉFÉRENCÉES par `@id`, jamais redéfinies : le nœud `Person` de
 * Williams vit dans `williams-person.ts` (sur sa propre page), et le redécrire ici
 * ferait deux descriptions concurrentes de la même entité.
 */

import { SITE_URL, buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/seo";
import { FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import {
  HUB_DATE_MAJ,
  HUB_FAQ,
  HUB_META_DESCRIPTION,
  HUB_REPONSE,
  HUB_TITRE,
} from "@/content/equipe/hub";

export const HUB_URL = `${SITE_URL}/fr/equipe`;

/** `@id` du nœud Person d'une fiche indexable (Williams : l'identifiant canonique inchangé). */
export function idPersonneHub(slug: string, estDirigeantPrincipal: boolean): string {
  return estDirigeantPrincipal ? FOUNDER_PERSON_ID : `${SITE_URL}/fr/equipe/${slug}#person`;
}

export function buildEquipeHubJsonLd(
  indexables: ReadonlyArray<{ slug: string; estDirigeantPrincipal: boolean }>,
  /** `AAAA-MM-JJ` : la date visible du hub (`dateMajHub`) ; sans elle, la révision éditoriale fixe. */
  dateMaj: string = HUB_DATE_MAJ,
): Array<Record<string, unknown>> {
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${HUB_URL}#collection`,
    url: HUB_URL,
    name: HUB_TITRE,
    description: HUB_META_DESCRIPTION,
    abstract: HUB_REPONSE,
    inLanguage: "fr",
    dateModified: `${dateMaj}T00:00:00.000Z`,
    isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    breadcrumb: { "@id": `${HUB_URL}#breadcrumb` },
    mainEntity: { "@id": `${HUB_URL}#liste` },
    speakable: buildSpeakableSpecification({ selectors: ["[data-hub-reponse]"] }),
  };

  const liste = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${HUB_URL}#liste`,
    name: HUB_TITRE,
    numberOfItems: indexables.length,
    itemListElement: indexables.map((f, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: f.estDirigeantPrincipal ? founderUrl() : `${SITE_URL}/fr/equipe/${f.slug}`,
      item: { "@id": idPersonneHub(f.slug, f.estDirigeantPrincipal) },
    })),
  };

  const fil = buildBreadcrumbJsonLd({
    locale: "fr",
    items: [
      { name: "Accueil", href: "/" },
      { name: "Équipe", href: "/equipe" },
    ],
  }) as unknown as Record<string, unknown>;

  const faq = buildFaqJsonLd({
    items: HUB_FAQ.map(({ question, answer }) => ({ question, answer })),
    authorId: FOUNDER_PERSON_ID,
    dateModified: `${dateMaj}T00:00:00.000Z`,
  }) as unknown as Record<string, unknown>;

  return [collection, liste, fil, faq];
}

/**
 * `ItemList` de la CARTE (G7) : calculé sur les MÊMES fiches que la carte et sa liste texte. Williams n'a
 * jamais de point ; chaque entrée est une personne référencée par `@id`, jamais redéfinie.
 * `idListe` distingue plusieurs cartes d'une même page.
 */
export function buildCarteItemListJsonLd(
  fiches: ReadonlyArray<{ slug: string; estDirigeantPrincipal?: boolean }>,
  { url = HUB_URL, idListe = "carte", nom = "Où sont les collaborateurs d'Axion-IA.com" } = {},
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${url}#${idListe}`,
    name: nom,
    numberOfItems: fiches.length,
    itemListElement: fiches.map((f, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/fr/equipe/${f.slug}`,
      item: { "@id": idPersonneHub(f.slug, f.estDirigeantPrincipal === true) },
    })),
  };
}
