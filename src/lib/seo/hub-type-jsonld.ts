/**
 * F2 (lot L4) : JSON-LD d'un hub par type (`/fr/equipe/<hub_slug>`), un seul `@graph` :
 * CollectionPage (`name` = titre, `isPartOf` le WebSite Axion-IA.com) + ItemList de RÉFÉRENCES `@id`
 * des Person indexables (jamais redéfinies : chaque fiche porte la sienne) + BreadcrumbList
 * (Accueil › Équipe › libellé public) + FAQPage = exactement les Q/R visibles (absente si aucune).
 */
import { SITE_URL, buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/seo";
import type { HubType } from "@/lib/equipe/hub-type";

export function urlHubType(hubSlug: string): string {
  return `${SITE_URL}/fr/equipe/${hubSlug}`;
}

export function buildHubTypeJsonLd(hub: HubType): Array<Record<string, unknown>> {
  const url = urlHubType(hub.hubSlug);
  const dateModified = hub.derniereMaj?.toISOString();
  const collection: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#collection`,
    url,
    name: hub.type.titreHub,
    ...(hub.type.phraseHub ? { description: hub.type.phraseHub } : {}),
    inLanguage: "fr",
    ...(dateModified ? { dateModified } : {}),
    isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: "Axion-IA.com" },
    about: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    breadcrumb: { "@id": `${url}#breadcrumb` },
    mainEntity: { "@id": `${url}#liste` },
  };

  const liste = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${url}#liste`,
    name: hub.type.titreHub,
    numberOfItems: hub.fiches.length,
    itemListElement: hub.fiches.map((f, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/fr/equipe/${f.slug}`,
      item: { "@id": `${SITE_URL}/fr/equipe/${f.slug}#person` },
    })),
  };

  const fil = {
    ...(buildBreadcrumbJsonLd({
      locale: "fr",
      items: [
        { name: "Accueil", href: "/" },
        { name: "Équipe", href: "/equipe" },
        { name: hub.type.libellePublic, href: `/equipe/${hub.hubSlug}` },
      ],
    }) as unknown as Record<string, unknown>),
    "@id": `${url}#breadcrumb`,
  };

  const graphe: Array<Record<string, unknown>> = [collection, liste, fil];
  if (hub.type.faq.length > 0) {
    graphe.push(
      buildFaqJsonLd({
        items: hub.type.faq.map(({ question, reponse }) => ({ question, answer: reponse })),
        ...(dateModified ? { dateModified } : {}),
      }) as unknown as Record<string, unknown>,
    );
  }
  return graphe;
}
