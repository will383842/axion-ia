// JSON-LD des pages de catégorie du blog (hub et catégorie) — pur, testable.
//
// Contrat de la NOTE-SEO-GEO-HUB (§3) :
//   • une CollectionPage par page, `abstract` repris MOT POUR MOT de l'intro
//     visible (`#axion-direct-answer`), `speakable` sur cette intro ;
//   • `mainEntity` → l'ItemList de la page, avec un `@id` partagé ;
//   • `breadcrumb` → le BreadcrumbList émis par le composant <Breadcrumbs>
//     (même `@id` `<url>#breadcrumb`, pas de doublon) ;
//   • ItemList : articles visibles, dans l'ordre d'affichage, positions 1..N,
//     `itemListOrder` décroissant.
import type { Locale } from "@/i18n/routing";
import { auteurJsonLd } from "@/lib/seo/plume-ia";
import { buildCollectionPageJsonLd, buildItemListJsonLd, SITE_URL } from "@/lib/seo";

export interface CategoryJsonLdPost {
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly publishedAt: string;
  readonly route: "blog" | "actualites" | "guides";
  readonly author: string;
}

export interface CategoryJsonLdInput {
  readonly locale: Locale;
  readonly slug: string;
  readonly label: string;
  /** Texte exact de l'intro visible (paragraphe `#axion-direct-answer`). */
  readonly intro: string;
  readonly dateModified?: string | null;
  readonly posts: ReadonlyArray<CategoryJsonLdPost>;
}

export interface CategoryHubJsonLdItem {
  readonly slug: string;
  readonly label: string;
  readonly description: string;
}

export interface CategoryHubJsonLdInput {
  readonly locale: Locale;
  readonly name: string;
  readonly intro: string;
  readonly dateModified?: string | null;
  readonly categories: ReadonlyArray<CategoryHubJsonLdItem>;
}

const ITEM_LIST_ORDER_DESCENDING = "https://schema.org/ItemListOrderDescending";

function categoryPath(slug: string, locale: Locale): string {
  return `/blog/${locale === "fr" ? "categorie" : "category"}/${slug}`;
}

function articleUrl(locale: Locale, post: CategoryJsonLdPost): string {
  return `${SITE_URL}/${locale}/${post.route}/${post.slug}`;
}

/** JSON-LD d'une page `/blog/categorie/[slug]`. */
export function buildCategoryJsonLd({
  locale,
  slug,
  label,
  intro,
  dateModified,
  posts,
}: CategoryJsonLdInput) {
  const path = categoryPath(slug, locale);
  const pageUrl = `${SITE_URL}/${locale}${path}`;
  const itemListId = `${pageUrl}#itemlist`;

  const itemList =
    posts.length > 0
      ? {
          ...buildItemListJsonLd({
            locale,
            path,
            name: `${label} — ${locale === "fr" ? "Articles" : "Articles"}`,
            items: posts.map((post, index) => ({
              position: index + 1,
              name: post.title,
              url: articleUrl(locale, post),
              ...(post.excerpt ? { description: post.excerpt } : {}),
            })),
          }),
          "@id": itemListId,
          itemListOrder: ITEM_LIST_ORDER_DESCENDING,
        }
      : null;

  const hasPart = posts.map((post) => ({
    "@type": "Article",
    headline: post.title,
    url: articleUrl(locale, post),
    datePublished: post.publishedAt,
    author: auteurJsonLd(post.author, SITE_URL),
  }));

  const collection = buildCollectionPageJsonLd({
    locale,
    path,
    // NOTE §3 : `name` = H1.
    name: label,
    abstract: intro,
    ...(dateModified ? { dateModified } : {}),
    // NOTE §2/§3 : seule l'intro citable est déclarée speakable (maquette v4).
    speakable: { selectors: ["#axion-direct-answer"] },
    mainEntity: { "@id": itemListId },
    breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
    ...(hasPart.length > 0 ? { hasPart } : {}),
  });

  return { collection, itemList };
}

/** JSON-LD du hub `/blog/categorie` (liste des catégories). */
export function buildCategoryHubJsonLd({
  locale,
  name,
  intro,
  dateModified,
  categories,
}: CategoryHubJsonLdInput) {
  const path = `/blog/${locale === "fr" ? "categorie" : "category"}`;
  const pageUrl = `${SITE_URL}/${locale}${path}`;
  const itemListId = `${pageUrl}#itemlist`;

  const itemList = {
    ...buildItemListJsonLd({
      locale,
      path,
      name,
      items: categories.map((category, index) => ({
        position: index + 1,
        name: category.label,
        url: `${SITE_URL}/${locale}${categoryPath(category.slug, locale)}`,
        ...(category.description ? { description: category.description } : {}),
      })),
    }),
    "@id": itemListId,
    itemListOrder: ITEM_LIST_ORDER_DESCENDING,
  };

  const collection = buildCollectionPageJsonLd({
    locale,
    path,
    name,
    abstract: intro,
    ...(dateModified ? { dateModified } : {}),
    speakable: { selectors: ["#axion-direct-answer"] },
    mainEntity: { "@id": itemListId },
    breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
    hasPart: categories.map((category) => ({
      "@type": "CollectionPage",
      "@id": `${SITE_URL}/${locale}${categoryPath(category.slug, locale)}#collectionpage`,
      name: category.label,
      url: `${SITE_URL}/${locale}${categoryPath(category.slug, locale)}`,
      description: category.description,
    })),
  });

  return { collection, itemList };
}
