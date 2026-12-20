/**
 * Données structurées de la Méthodologie v2027 : WebPage (speakable). `Article` conservé comme l'ancienne page (E-E-A-T).
 * Le HowTo est RETIRÉ (A-REPORTER-DANS-LE-CODE § 1.4 : accord de PC 3 non obtenu, aucun nouveau HowTo). Le BreadcrumbList
 * vient de `FilAriane`, la FAQPage du corps (même liste que le texte visible). Pas de `Organization` redéclarée.
 */
import { SITE_URL, buildArticleJsonLd, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdMethodologie2027() {
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
  const article = buildArticleJsonLd({
    locale: "fr",
    path: CHEMIN,
    headline: TITRE_META,
    description: DESCRIPTION_META,
    datePublished: "2025-12-01",
    dateModified: DATE_MAJ_ISO,
    articleSection: "Méthodologie",
    keywords: ["méthodologie IA", "audit IA", "mise en place IA", "gains IA"],
  });
  return [page, article] as const;
}
