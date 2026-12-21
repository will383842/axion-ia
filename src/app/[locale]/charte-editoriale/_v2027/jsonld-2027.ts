/**
 * Données structurées de la Charte éditoriale v2027 : WebPage (speakable : H1, « En bref », questions ; `about` = l'organisation
 * du site, comme la maquette). Le BreadcrumbList vient de `FilAriane`, la FAQPage de `Faq` (même liste que le texte visible).
 * Pas d'`Organization` redéclarée.
 */
import { SITE_URL, buildArticleJsonLd, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdCharte2027() {
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    inLanguage: "fr-FR",
    datePublished: "2026-05-18",
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    about: { "@id": `${SITE_URL}/#organization` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]", "[data-faq-q]"] },
  });
  // Article (EEAT) : la charte est un document éditorial signé (auteur Person + éditeur Organization par défaut de la
  // factory). Mêmes champs que l'ancienne page ; dateModified = date de mise à jour de la v2027.
  const article = buildArticleJsonLd({
    locale: "fr",
    path: CHEMIN,
    headline: "Charte éditoriale Axion-IA.com",
    description:
      "Mission, process de revue, sources, transparence IA (AI Act art. 50), corrections et indépendance éditoriale d'Axion-IA.com.",
    datePublished: "2026-05-18",
    dateModified: DATE_MAJ_ISO,
    articleSection: "Transparence éditoriale",
    keywords: ["charte éditoriale", "transparence IA", "AI Act art. 50", "EEAT", "corrections"],
  });
  return [page, article] as const;
}
