/**
 * Données structurées du Plan du site v2027 : WebPage + CollectionPage (speakable : H1, « En bref »), ItemList des pages
 * INDEXABLES (les pages d'accès, de réglage et la recherche restent visibles mais hors liste). Le BreadcrumbList vient de
 * `FilAriane`. Pas d'`Organization` redéclarée.
 */
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, RUBRIQUES, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function pagesIndexables() {
  return RUBRIQUES.flatMap((r) => r.liens).filter((l) => l.indexable !== false);
}

export function jsonLdPlan2027() {
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    inLanguage: "fr-FR",
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    about: { "@id": `${SITE_URL}/#organization` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    extra: { mainEntity: [{ "@id": `${URL_PAGE}#liste` }] },
  });
  const pages = pagesIndexables();
  const liste = {
    "@type": "ItemList",
    "@id": `${URL_PAGE}#liste`,
    name: "Pages du site",
    numberOfItems: pages.length,
    itemListElement: pages.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: p.nom,
      url: `${SITE_URL}${p.href}`,
    })),
  };
  return [{ ...page, "@type": ["WebPage", "CollectionPage"] }, liste] as const;
}
