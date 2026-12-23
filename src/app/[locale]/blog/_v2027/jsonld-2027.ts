import { buildBreadcrumbJsonLd, buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import { hrefArticle, type CarteArticle2027 } from "./commun";

/** ItemList = EXACTEMENT les articles visibles de la page, dans l'ordre d'affichage (positions 1..N). */
export function itemListBlog2027(
  chemin: string,
  nom: string,
  articles: ReadonlyArray<CarteArticle2027>,
  decalage = 0,
): Record<string, unknown> {
  return {
    "@type": "ItemList",
    "@id": `${SITE_URL}/fr${chemin}#itemlist`,
    name: nom,
    inLanguage: "fr",
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    numberOfItems: articles.length,
    itemListElement: articles.map((a, i) => ({
      "@type": "ListItem",
      position: decalage + i + 1,
      url: `${SITE_URL}${hrefArticle(a)}`,
      name: a.titre,
    })),
  };
}

/** CollectionPage d'un hub : `abstract` = « En bref » visible, `speakable` sur ce paragraphe. */
export function collectionBlog2027(opts: {
  chemin: string;
  nom: string;
  bref: string;
  majLe: string | null;
}): Record<string, unknown> {
  return buildCollectionPageJsonLd({
    locale: "fr",
    path: opts.chemin,
    name: opts.nom,
    abstract: opts.bref,
    ...(opts.majLe ? { dateModified: opts.majLe } : {}),
    speakable: { selectors: ["#axion-direct-answer"] },
    mainEntity: { "@id": `${SITE_URL}/fr${opts.chemin}#itemlist` },
    breadcrumb: { "@id": `${SITE_URL}/fr${opts.chemin}#breadcrumb` },
  }) as Record<string, unknown>;
}

export { buildBreadcrumbJsonLd };
