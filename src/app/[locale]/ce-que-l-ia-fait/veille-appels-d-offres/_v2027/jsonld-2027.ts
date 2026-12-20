/**
 * Données structurées de la page, reprises de la maquette (`@graph`) : les nœuds `Organization` et `WebSite` ne sont PAS
 * redéclarés (ils vivent dans le layout, référencés par `@id`). Le FAQPage est construit depuis la MÊME liste que le texte visible.
 */
import { DATE_MAJ_ISO, URL_SITE } from "../../_v2027/commun";

import { CHEMIN, FAQ } from "./contenu-2027";

const URL_PAGE = `${URL_SITE}/fr${CHEMIN}`;

export function jsonLdVeilleAppelsOffres2027(): ReadonlyArray<Record<string, unknown>> {
  return [
    {
      "@type": "WebPage",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#webpage",
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres",
      name: "Veille des appels d’offres avec l’IA",
      description:
        "Une veille parcourt chaque jour les appels d’offres publiés et garde ceux de votre activité, avec un premier avis : à regarder ou à écarter. Vous décidez.",
      inLanguage: "fr-FR",
      dateModified: "2026-12-19",
      author: {
        "@id": "https://axion-ia.com/#organization",
      },
      isPartOf: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#collectionpage",
      },
      about: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#service",
      },
      primaryImageOfPage: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#image",
      },
      image: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#image",
      },
      publisher: {
        "@id": "https://axion-ia.com/#organization",
      },
      breadcrumb: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#breadcrumb",
      },
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: ["#hero-heading", "[data-en-bref]"],
      },
      datePublished: "2026-12-17",
    },
    {
      "@type": "ImageObject",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#image",
      url: "https://axion-ia.com/images/cas/veille-appels-d-offres-1200x630.jpg",
      contentUrl: "https://axion-ia.com/images/cas/veille-appels-d-offres-1200x630.jpg",
      encodingFormat: "image/jpeg",
      width: 1200,
      height: 630,
      caption:
        "Schéma : des avis publiés passent par une veille et ressortent en une note, avec pour chacun un premier avis : à regarder ou à écarter.",
    },
    {
      "@type": "Service",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#service",
      name: "Veille des appels d’offres",
      serviceType: "Veille des appels d’offres",
      description:
        "Une veille réglée sur votre activité parcourt les appels d’offres publiés et vous présente ceux qui vous concernent avec un premier avis. Vous décidez.",
      provider: {
        "@id": "https://axion-ia.com/#organization",
      },
      areaServed: {
        "@type": "Country",
        name: "France",
      },
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres",
      offers: {
        "@type": "Offer",
        description: "Mise en place sur devis écrit, après la Journée IA.",
        seller: {
          "@id": "https://axion-ia.com/#organization",
        },
      },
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
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/veille-appels-d-offres#breadcrumb",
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
          name: "Veille des appels d’offres",
        },
      ],
    },
  ];
}
