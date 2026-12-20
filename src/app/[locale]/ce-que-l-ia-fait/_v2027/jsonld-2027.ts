/**
 * Données structurées de la page, reprises de la maquette (`@graph`) : les nœuds `Organization` et `WebSite` ne sont PAS
 * redéclarés (ils vivent dans le layout, référencés par `@id`). Le FAQPage est construit depuis la MÊME liste que le texte visible.
 */
import { DATE_MAJ_ISO, URL_SITE } from "./commun";

import { CHEMIN, FAQ } from "./contenu-2027";

const URL_PAGE = `${URL_SITE}/fr${CHEMIN}`;

export function jsonLdCasUsageHub2027(): ReadonlyArray<Record<string, unknown>> {
  return [
    {
      "@type": "CollectionPage",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#collectionpage",
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait",
      name: "Ce que l’IA fait pour vous",
      description:
        "Des tâches précises de votre entreprise, association ou collectivité : ce que l’IA prépare, ce que vous validez. Exemples types, par fonction et secteur.",
      inLanguage: "fr-FR",
      dateModified: "2026-12-19",
      isPartOf: {
        "@id": "https://axion-ia.com/#website",
      },
      primaryImageOfPage: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#image",
      },
      image: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#image",
      },
      publisher: {
        "@id": "https://axion-ia.com/#organization",
      },
      breadcrumb: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#breadcrumb",
      },
      mainEntity: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#itemlist",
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
      "@type": "ItemList",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#itemlist",
      name: "Les exemples de tâches publiés",
      itemListOrder: "https://schema.org/ItemListUnordered",
      numberOfItems: 3,
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Trier vos e-mails",
          url: "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails",
          item: {
            "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#webpage",
          },
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Veille des appels d’offres",
          url: "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres",
          item: {
            "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#webpage",
          },
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Chiffres à jour, sans Excel",
          url: "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
          item: {
            "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel#webpage",
          },
        },
      ],
    },
    {
      "@type": "ImageObject",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#image",
      url: "https://axion-ia.com/images/cas/ce-que-l-ia-fait-1200x630.jpg",
      contentUrl: "https://axion-ia.com/images/cas/ce-que-l-ia-fait-1200x630.jpg",
      encodingFormat: "image/jpeg",
      width: 1200,
      height: 630,
      caption:
        "Schéma : quatre tâches préparées par l’IA (e-mails triés, appels d’offres repérés, chiffres à jour, réponses préparées), chacune à valider par vous.",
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
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#breadcrumb",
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
      ],
    },
  ];
}
