import { SITE_URL } from "@/lib/site-url";

/**
 * N10 — nœud BreadcrumbList pour un `@graph` écrit à la main, à partir d'adresses déjà
 * absolues (page hors `[locale]`, fiche dont l'adresse est calculée ailleurs). Même forme
 * que `buildBreadcrumbJsonLd` (`@id` = feuille + `#breadcrumb`, positions 1..n), sans
 * `@context` : le graphe qui le porte l'a déjà.
 *
 * Module à part (et non `lib/seo.ts`) : la landing du Tour France IA n'importe rien de la
 * coquille d'Axion et un test le garde.
 */
export function buildBreadcrumbNode(items: ReadonlyArray<{ name: string; url: string }>) {
  const leaf = items[items.length - 1];
  return {
    "@type": "BreadcrumbList",
    "@id": `${leaf?.url ?? SITE_URL}#breadcrumb`,
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  } as const;
}
