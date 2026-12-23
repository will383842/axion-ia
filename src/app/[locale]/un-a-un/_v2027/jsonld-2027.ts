/**
 * Données structurées du Coaching IA v2027 : WebPage (speakable), Service (un seul, aucun prix), FAQPage.
 * Le BreadcrumbList est émis par `FilAriane` ; `Organization`, `WebSite` et `Person` restent au layout.
 * Texte visible = JSON-LD : la FAQ est lue de `FAQ_VISIBLES`, la description du Service est l'« En bref ».
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "@/lib/og-format";
import {
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildFaqJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
  urlOgParDefaut,
} from "@/lib/seo";

import {
  CHEMIN,
  DATE_MAJ_ISO,
  DESCRIPTION_META,
  EN_BREF,
  FAQ_VISIBLES,
  H1_TEXTE,
  PROFILS,
  TITRE_META,
} from "./contenu-2027";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const COACHING_SERVICE_ID = `${SITE_URL}/fr/un-a-un#service`;
export const COACHING_WEBPAGE_ID = `${SITE_URL}/fr/un-a-un#webpage`;

export const COACHING_FORMATS_ID = `${SITE_URL}/fr/un-a-un#formats`;

/** Les quatre nœuds, dans l'ordre : Service, WebPage, FAQPage, ItemList des deux formats visibles (rebranchée). */
export function jsonLdCoaching2027() {
  const service = buildServiceJsonLd({
    locale: "fr",
    path: CHEMIN,
    id: COACHING_SERVICE_ID,
    name: "Coaching IA",
    description: EN_BREF,
    serviceType: "Coaching IA",
    areasServed: [{ type: "Country", name: "France" }],
    providerId: ORGANIZATION_ID,
    audience: { audienceType: "Dirigeants et collaborateurs" },
    mainEntityOfPageId: COACHING_WEBPAGE_ID,
  });

  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: H1_TEXTE,
    description: DESCRIPTION_META,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    about: { "@id": COACHING_SERVICE_ID },
    mentions: { "@id": COACHING_FORMATS_ID },
    breadcrumb: { "@id": `${SITE_URL}/fr/un-a-un#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    extra: {
      primaryImageOfPage: {
        "@type": "ImageObject",
        "@id": `${SITE_URL}/fr/un-a-un#primaryimage`,
        url: urlOgParDefaut({ title: TITRE_META, path: CHEMIN }),
        width: OG_IMAGE_LARGEUR,
        height: OG_IMAGE_HAUTEUR,
      },
    },
  });

  const faqBase = buildFaqJsonLd({
    items: FAQ_VISIBLES.map((f) => ({ question: f.q, answer: f.r })),
    authorId: FOUNDER_PERSON_ID,
    speakable: false,
    dateModified: DATE_MAJ_ISO,
  });
  const faq = {
    ...faqBase,
    "@id": `${SITE_URL}/fr/un-a-un#faq`,
    isPartOf: { "@id": COACHING_WEBPAGE_ID },
  };

  // ItemList de l'ancienne page (deux formats), rebranchée sur les deux profils VISIBLES de la section « profils » :
  // mêmes titres, mêmes phrases. Le collaborateur garde le lien affiché ; le dirigeant n'en a pas, il pointe la section.
  const formats = {
    ...buildItemListJsonLd({
      locale: "fr",
      path: CHEMIN,
      name: `${PROFILS.titre.avant}${PROFILS.titre.accent}`,
      items: [
        {
          position: 1,
          name: PROFILS.dirigeant.titre,
          url: `${SITE_URL}/fr${CHEMIN}#profils`,
          description: PROFILS.dirigeant.phrase,
        },
        {
          position: 2,
          name: PROFILS.collaborateur.titre,
          url: `${SITE_URL}${PROFILS.collaborateur.lien.href}`,
          description: PROFILS.collaborateur.phrase,
        },
      ],
    }),
    "@id": COACHING_FORMATS_ID,
  };

  return [service, webPage, faq, formats] as const;
}
