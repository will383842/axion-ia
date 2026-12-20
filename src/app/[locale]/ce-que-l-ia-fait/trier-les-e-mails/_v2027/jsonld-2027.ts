/**
 * Données structurées de la page, reprises de la maquette (`@graph`) : les nœuds `Organization` et `WebSite` ne sont PAS
 * redéclarés (ils vivent dans le layout, référencés par `@id`). Le FAQPage est construit depuis la MÊME liste que le texte visible.
 */
import { DATE_MAJ_ISO, URL_SITE } from "../../_v2027/commun";

import { CHEMIN, FAQ } from "./contenu-2027";

const URL_PAGE = `${URL_SITE}/fr${CHEMIN}`;

export function jsonLdTriEmails2027(): ReadonlyArray<Record<string, unknown>> {
  return [
    {
      "@type": "WebPage",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#webpage",
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails",
      name: "Trier vos e-mails avec l’IA",
      description:
        "L’IA classe vos e-mails par sujet et par urgence, puis prépare des brouillons de réponse. Vous relisez et envoyez. Exemple type, sur données fictives.",
      inLanguage: "fr-FR",
      datePublished: "2026-12-17",
      dateModified: "2026-12-19",
      isPartOf: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait#collectionpage",
      },
      about: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#service",
      },
      primaryImageOfPage: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#image",
      },
      image: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#image",
      },
      publisher: {
        "@id": "https://axion-ia.com/#organization",
      },
      breadcrumb: {
        "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#breadcrumb",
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
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#image",
      url: "https://axion-ia.com/images/cas/trier-les-e-mails-1200x630.png",
      contentUrl: "https://axion-ia.com/images/cas/trier-les-e-mails-1200x630.png",
      encodingFormat: "image/png",
      width: 1200,
      height: 630,
      caption:
        "Schéma : des e-mails en désordre passent par l’IA et ressortent classés en trois groupes, dont un groupe de brouillons à relire.",
    },
    {
      "@type": "Service",
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#service",
      name: "Tri des e-mails et brouillons de réponse",
      serviceType: "Tri des e-mails et préparation des réponses",
      description:
        "L’IA classe vos e-mails par sujet et par urgence et prépare des brouillons de réponse. Vous relisez et envoyez.",
      provider: {
        "@id": "https://axion-ia.com/#organization",
      },
      areaServed: {
        "@type": "Country",
        name: "France",
      },
      url: "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails",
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
      "@id": "https://axion-ia.com/fr/ce-que-l-ia-fait/trier-les-e-mails#breadcrumb",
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
          name: "Trier vos e-mails",
        },
      ],
    },
  ];
}
