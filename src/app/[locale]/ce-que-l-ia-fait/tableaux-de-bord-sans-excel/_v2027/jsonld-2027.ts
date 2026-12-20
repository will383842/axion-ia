/**
 * Données structurées de la page, reprises de la maquette (`@graph`) : les nœuds `Organization` et `WebSite` ne sont PAS
 * redéclarés (ils vivent dans le layout, référencés par `@id`). Le FAQPage est construit depuis la MÊME liste que le texte visible.
 */
import { DATE_MAJ_ISO, URL_SITE } from "../../_v2027/commun";

import { CHEMIN, FAQ } from "./contenu-2027";

const URL_PAGE = `${URL_SITE}/fr${CHEMIN}`;

export function jsonLdTableauDeBord2027(): ReadonlyArray<Record<string, unknown>> {
  return [
    {
      "@type": "WebPage",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#webpage",
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
      name: "Tableau de bord sans Excel, chiffres à jour",
      description:
        "Un tableau de bord relie vos fichiers Excel et vos logiciels, avec un commentaire en langage courant sous les chiffres. Vos fichiers restent en place.",
      inLanguage: "fr-FR",
      datePublished: "2026-12-17",
      dateModified: "2026-12-19",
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
      caption:
        "Schéma : plusieurs fichiers de tableur sont reliés à une page unique qui affiche des courbes, des barres, un anneau et un commentaire.",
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
    {
      "@type": "BreadcrumbList",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#breadcrumb",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Accueil",
          item: "https://axion-ia.com/fr",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Ce que l’IA fait pour vous",
          item: "https://axion-ia.com/fr/ce-que-l-ia-fait",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Chiffres à jour sur une page",
        },
      ],
    },
  ];
}
