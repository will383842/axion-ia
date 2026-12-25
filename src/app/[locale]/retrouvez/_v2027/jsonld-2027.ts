/**
 * Données structurées de « Retrouvez Axion-IA.com » : WebPage + CollectionPage (speakable : H1, « En bref ») et ItemList
 * des fiches EN LIGNE seulement (une carte « Bientôt » n'a pas d'adresse vérifiée). Le FAQPage vient de `Faq`, le
 * BreadcrumbList de `FilAriane`. `Organization` n'est pas redéclarée : la page y renvoie par son @id.
 */
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";
import { FICHES } from "./donnees";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function fichesEnLigne() {
  return FICHES.filter((f) => f.statut === "en-ligne" && f.url !== null);
}

export function jsonLdRetrouvez2027() {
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
    extra: { mainEntity: [{ "@id": `${URL_PAGE}#fiches` }] },
  });
  const fiches = fichesEnLigne();
  const liste = {
    "@type": "ItemList",
    "@id": `${URL_PAGE}#fiches`,
    name: "Fiches et réseaux d’Axion-IA.com",
    numberOfItems: fiches.length,
    itemListElement: fiches.map((f, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: f.nom,
      url: f.url,
    })),
  };
  return [{ ...page, "@type": ["WebPage", "CollectionPage"] }, liste] as const;
}
