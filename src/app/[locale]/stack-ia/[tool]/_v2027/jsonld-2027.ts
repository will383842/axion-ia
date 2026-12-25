import type { StackTool } from "@/content/stack-ia";
import type { StackToolDetail } from "@/content/stack-ia-details";
import { SITE_EDITORIAL_DATE, SITE_URL, buildWebPageJsonLd } from "@/lib/seo";
import { DATE_MAJ_STACK_2027 } from "../../_v2027/contenu-2027";
import { descriptionOutil2027 } from "./contenu-2027";

/**
 * WebPage + Thing d'une fiche outil (jamais Product ni SoftwareApplication vendu : Axion-IA.com ne vend pas ces
 * outils). Le fil d'Ariane est émis par `FilAriane`, le FAQPage par la page, depuis la FAQ visible.
 */
export function jsonLdOutil2027(tool: StackTool, detail: StackToolDetail) {
  const url = `${SITE_URL}/fr/stack-ia/${tool.id}`;
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: `/stack-ia/${tool.id}`,
      name: `${tool.name} en entreprise`,
      description: descriptionOutil2027(tool),
      id: `${url}#webpage`,
      datePublished: SITE_EDITORIAL_DATE,
      dateModified: DATE_MAJ_STACK_2027,
      about: { "@id": `${url}#outil` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }),
    {
      "@context": "https://schema.org",
      "@type": "Thing",
      "@id": `${url}#outil`,
      name: tool.name,
      url,
      description: detail.fr.summary,
    },
  ];
}
