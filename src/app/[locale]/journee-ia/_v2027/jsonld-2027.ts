/**
 * Données structurées de la Journée IA v2027 : WebPage, Service + Offer, FAQPage (texte visible = JSON-LD).
 * Le BreadcrumbList est émis par `FilAriane` ; `Organization`, `WebSite` et `Person` restent au layout.
 * Le prix de l'Offer vient de `JOURNEE_IA_TIER` (jamais tapé) ; la description du Service est celle de ce corps
 * (aucune durée du déroulé, aucun « prix unique »).
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "@/lib/og-format";
import { JOURNEE_IA_TIER, prixAffichable } from "@/content/pricing";
import {
  JOURNEE_IA_SERVICE_ID,
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildFaqJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
  urlOgParDefaut,
} from "@/lib/seo";
import { JOURNEE_IA_WEBPAGE_ID } from "@/lib/seo/journee-ia-service";

import {
  CHEMIN,
  DATE_MAJ_ISO,
  DESCRIPTION_META,
  FAQ_VISIBLES,
  PRIX_HT,
  SEUIL_HT,
  TITRE_META,
} from "./contenu-2027";
import { FAQ_RETROUVEE_JOURNEE } from "./faq-retrouvee-2027";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;

const DESCRIPTION_SERVICE = `Audit IA et formation des équipes en une journée, dans vos locaux, partout en France : l’audit de vos tâches le matin, la formation des équipes l’après-midi (une attestation par personne, article 4 de l’AI Act), le point du soir, puis un rapport chiffré en heures et en euros. ${PRIX_HT}, remboursée si moins de ${SEUIL_HT} de gains identifiés par an (conditions : CGV art. 47.10).`;

/** Les trois nœuds, dans l'ordre : Service, WebPage, FAQPage. */
export function jsonLdJourneeIa2027() {
  const prix = JOURNEE_IA_TIER.priceFlat;
  if (prix === undefined) throw new Error("JOURNEE_IA_TIER doit porter un prix (priceFlat).");

  const service = buildServiceJsonLd({
    locale: "fr",
    path: CHEMIN,
    id: JOURNEE_IA_SERVICE_ID,
    name: "La Journée IA",
    description: DESCRIPTION_SERVICE,
    priceEur: prix,
    prixPublic: prixAffichable(JOURNEE_IA_TIER),
    serviceType: "Audit et formation à l’IA en entreprise",
    alternateName: ["Journée d’audit et de formation IA"],
    category: "Formation et conseil en intelligence artificielle",
    areasServed: [{ type: "Country", name: "France" }],
    availableChannels: [{ name: "Dans les locaux du client, partout en France" }],
    providerId: ORGANIZATION_ID,
    audience: { audienceType: "Entreprises, associations, collectivités et administrations" },
    offer: {
      unitText: "journée",
      unitCode: "DAY",
      valueAddedTaxIncluded: false,
      eligibleCustomerType: "http://purl.org/goodrelations/v1#Business",
      sellerId: ORGANIZATION_ID,
    },
    termsOfService: `${SITE_URL}/fr/conditions-generales`,
    mainEntityOfPageId: JOURNEE_IA_WEBPAGE_ID,
  });

  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    about: { "@id": JOURNEE_IA_SERVICE_ID },
    breadcrumb: { "@id": `${SITE_URL}/fr/journee-ia#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    extra: {
      primaryImageOfPage: {
        "@type": "ImageObject",
        "@id": `${SITE_URL}/fr/journee-ia#primaryimage`,
        url: urlOgParDefaut({ title: TITRE_META, path: CHEMIN }),
        width: OG_IMAGE_LARGEUR,
        height: OG_IMAGE_HAUTEUR,
      },
    },
  });

  const faqBase = buildFaqJsonLd({
    // Questions du haut, puis celles du bloc « Autres questions » du bas de page : toutes visibles, une seule FAQPage.
    items: [...FAQ_VISIBLES, ...FAQ_RETROUVEE_JOURNEE].map((f) => ({ question: f.q, answer: f.r })),
    authorId: FOUNDER_PERSON_ID,
    speakable: false,
    dateModified: DATE_MAJ_ISO,
  });
  const faq = {
    ...faqBase,
    "@id": `${SITE_URL}/fr/journee-ia#faq`,
    isPartOf: { "@id": JOURNEE_IA_WEBPAGE_ID },
  };

  return [service, webPage, faq] as const;
}
