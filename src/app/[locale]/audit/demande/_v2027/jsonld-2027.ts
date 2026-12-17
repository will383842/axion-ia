/** Données structurées de la demande d'audit IA v2027 : WebPage + ContactPage. BreadcrumbList par `FilAriane`, FAQPage par `Faq`. */
import { SITE_EDITORIAL_DATE, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN_DEMANDE, DATE_MAJ_ISO, DEMANDE } from "../../_v2027/contenu-2027";

const SPEAKABLE = { selectors: ["#hero-heading", "[data-en-bref]"] };

export function jsonLdAuditDemande2027() {
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: CHEMIN_DEMANDE,
      name: "Demander un audit IA : six questions",
      type: "ContactPage",
      description: DEMANDE.descriptionMeta,
      datePublished: SITE_EDITORIAL_DATE,
      dateModified: DATE_MAJ_ISO,
      speakable: SPEAKABLE,
    }),
  ] as const;
}
