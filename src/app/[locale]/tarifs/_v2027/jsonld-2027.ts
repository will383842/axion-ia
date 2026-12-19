/**
 * Données structurées de Tarifs v2027 : CollectionPage (speakable) dont l'ItemList est l'entité principale.
 * Le BreadcrumbList est émis par `FilAriane`, la FAQPage par `Faq` (même liste que le texte visible) ; `Organization`
 * et `WebSite` restent au layout. Le `Service` + `Offer` de la Journée IA est émis par `/fr/journee-ia`, jamais ici :
 * l'ItemList ne porte aucun montant (la garde R7 refuse tout prix hors `1490` dans le JSON-LD).
 */
import { SITE_URL, buildCollectionPageJsonLd, buildItemListJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, PRESTATIONS, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdTarifs2027() {
  const liste = buildItemListJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Prestations d’Axion-IA.com",
    items: PRESTATIONS.map((p, i) => ({
      url: `${SITE_URL}/fr${p.href}`,
      name: p.nom,
      description: p.description,
      position: i + 1,
    })),
  });
  const page = buildCollectionPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    mainEntity: { "@id": `${URL_PAGE}#prestations` },
  });
  return [page, { ...liste, "@id": `${URL_PAGE}#prestations` }] as const;
}
