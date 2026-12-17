/**
 * Données structurées de « Combien coûte un audit IA ? » v2027 : le Service de la Journée IA (construit à UN seul endroit,
 * prix lu dans `JOURNEE_IA_TIER`), WebPage. Le FAQPage est émis par `Faq` (même liste que le texte visible), le
 * BreadcrumbList par `FilAriane`. Ni `AggregateRating`, ni `HowTo`.
 */
import { SITE_EDITORIAL_DATE, SITE_URL, buildWebPageJsonLd } from "@/lib/seo";
import { JOURNEE_IA_SERVICE_ID, buildJourneeIaServiceJsonLd } from "@/lib/seo/journee-ia-service";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META } from "./contenu-2027";

export function jsonLdPrixAuditIa2027() {
  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Combien coûte un audit IA en entreprise ?",
    description: DESCRIPTION_META,
    id: `${SITE_URL}/fr${CHEMIN}#webpage`,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    about: { "@id": JOURNEE_IA_SERVICE_ID },
    breadcrumb: { "@id": `${SITE_URL}/fr${CHEMIN}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
  return [buildJourneeIaServiceJsonLd(), webPage] as const;
}
