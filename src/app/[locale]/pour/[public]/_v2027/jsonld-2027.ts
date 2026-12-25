/**
 * Données structurées d'une page « L'IA pour <public> » v2027 : WebPage (speakable sur le titre et la réponse
 * citable, image principale, FAQ en entité principale), Service (public visé, prix de la Journée IA lu de
 * `pricing.ts`), ItemList des tâches et FAQPage (même liste que le texte visible, signée du fondateur). Le
 * BreadcrumbList est émis par `FilAriane`. Organization et WebSite ne sont pas redéclarés : renvois vers
 * `/#organization` et `/#website` (layout).
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import {
  SITE_URL,
  buildFaqJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";

import { CHEMIN_POUR, DATE_MAJ_ISO, type PagePour } from "./contenu-2027";

export const texteTitre = (t: { avant: string; accent: string; apres: string }): string =>
  `${t.avant}${t.accent}${t.apres}`;

export function jsonLdPour(p: PagePour) {
  const chemin = `${CHEMIN_POUR}/${p.slug}`;
  const url = `${SITE_URL}/fr${chemin}`;
  const h1 = texteTitre(p.h1);
  const service = buildServiceJsonLd({
    locale: "fr",
    path: chemin,
    id: `${url}#service`,
    name: `La Journée IA ${p.pastille.replace(/^Pour /, "pour ")}`,
    description: p.descriptionMeta,
    serviceType: "Audit et formation à l’IA en entreprise (Journée IA)",
    ...(typeof JOURNEE_IA_TIER.priceFlat === "number"
      ? { priceEur: JOURNEE_IA_TIER.priceFlat }
      : {}),
    prixPublic: true,
    offer: { valueAddedTaxIncluded: false, unitText: "journée" },
    dateModified: DATE_MAJ_ISO,
    ...(p.audience.type === "BusinessAudience"
      ? {
          audience: {
            audienceType: p.audience.nom,
            ...(p.audience.min ? { minEmployees: p.audience.min } : {}),
            ...(p.audience.max ? { maxEmployees: p.audience.max } : {}),
          },
        }
      : {}),
    mainEntityOfPageId: `${url}#webpage`,
  });
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: chemin,
      name: h1,
      description: p.descriptionMeta,
      dateModified: DATE_MAJ_ISO,
      about: { "@id": `${url}#service` },
      mainEntity: { "@id": `${url}#faq` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      extra: {
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: `${SITE_URL}/og/pour/${p.slug}.jpg`,
          width: 1200,
          height: 630,
        },
      },
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }),
    // Public non commercial (association, administration, fédération) : Audience simple.
    p.audience.type === "Audience"
      ? { ...service, audience: { "@type": "Audience", audienceType: p.audience.nom } }
      : service,
    buildItemListJsonLd({
      locale: "fr",
      path: chemin,
      name: `Tâches préparées par l’IA : ${p.fil}`,
      items: p.taches.map((t, i) => ({
        position: i + 1,
        name: t.titre,
        url: `${url}#taches`,
        description: `${t.avant} → ${t.apres}`,
      })),
    }),
    {
      ...buildFaqJsonLd({
        items: p.faq.map((x) => ({ question: x.q, answer: x.r })),
        authorId: FOUNDER_PERSON_ID,
        dateModified: DATE_MAJ_ISO,
      }),
      "@id": `${url}#faq`,
    },
  ];
}
