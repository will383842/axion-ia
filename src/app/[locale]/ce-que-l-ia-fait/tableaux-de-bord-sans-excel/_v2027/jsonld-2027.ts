/**
 * Données structurées de la page, reprises de la maquette (`@graph`) : les nœuds `Organization` et `WebSite` ne sont PAS
 * redéclarés (ils vivent dans le layout, référencés par `@id`). Le FAQPage est construit depuis la MÊME liste que le texte visible.
 */
import { buildBreadcrumbNode } from "@/lib/seo/breadcrumb-node";
import { DATE_MAJ_ISO, URL_SITE } from "../../_v2027/commun";

import { CHEMIN, DESCRIPTION_META, FAQ, IMAGE_PARTAGE } from "./contenu-2027";

const URL_PAGE = `${URL_SITE}/fr${CHEMIN}`;

export function jsonLdTableauDeBord2027(): ReadonlyArray<Record<string, unknown>> {
  return [
    {
      "@type": "WebPage",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#webpage",
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
      name: "Tableau de bord sans Excel, chiffres à jour",
      description: DESCRIPTION_META,
      inLanguage: "fr-FR",
      datePublished: "2026-12-17",
      dateModified: DATE_MAJ_ISO,
      isPartOf: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#collectionpage",
      },
      about: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#service",
      },
      primaryImageOfPage: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#image",
      },
      image: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#image",
      },
      publisher: {
        "@id": "https://axion-ia.com/#organization",
      },
      breadcrumb: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#breadcrumb",
      },
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: ["#hero-heading", "[data-en-bref]"],
      },
      author: {
        "@id": "https://axion-ia.com/#organization",
      },
    },
    {
      "@type": "ImageObject",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#image",
      url: "https://axion-ia.com/images/cas/tableaux-de-bord-sans-excel-1200x630.png",
      contentUrl: "https://axion-ia.com/images/cas/tableaux-de-bord-sans-excel-1200x630.png",
      encodingFormat: "image/png",
      width: 1200,
      height: 630,
      caption: IMAGE_PARTAGE.alt,
    },
    {
      "@type": "Service",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#service",
      name: "Tableau de bord à partir de vos fichiers",
      serviceType: "Tableau de bord",
      description:
        "Un tableau de bord relie vos fichiers et vos logiciels et affiche vos chiffres clés à jour, avec un commentaire en langage courant. Vous validez les règles.",
      provider: {
        "@id": "https://axion-ia.com/#organization",
      },
      areaServed: {
        "@type": "Country",
        name: "France",
      },
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
    },
    {
      "@type": "FAQPage",
      "@id": URL_PAGE + "#faq",
      inLanguage: "fr-FR",
      dateModified: DATE_MAJ_ISO,
      mainEntity: FAQ.map((x) => ({
        "@type": "Question",
        name: x.q,
        acceptedAnswer: { "@type": "Answer", text: x.r },
      })),
    },
    buildBreadcrumbNode([
      { name: "Accueil", url: "https://axion-ia.com/fr" },
      { name: "Ce que l’IA fait pour vous", url: "https://axion-ia.com/fr/ce-que-l-ia-fait" },
      { name: "Chiffres à jour sur une page", url: URL_PAGE },
    ]),
  ];
}
