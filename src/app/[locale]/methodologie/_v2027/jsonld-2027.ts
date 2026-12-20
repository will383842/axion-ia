/**
 * Données structurées de la Méthodologie v2027 : WebPage (speakable) et HowTo (les 4 temps visibles, SANS durée ni coût :
 * registre, aucun délai chiffré de mise en place). `Article` conservé comme l'ancienne page (E-E-A-T). Le BreadcrumbList
 * vient de `FilAriane`, la FAQPage de `Faq` (même liste que le texte visible). Pas de `Organization` redéclarée.
 * ⚠️ HowTo conservé sans durée ni coût : accord de PC 3 demandé à la bascule (FICHE-SEO, « NON VÉRIFIÉ »).
 */
import { SITE_URL, buildArticleJsonLd, buildHowToJsonLd, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TEMPS, TITRE_META } from "./contenu-2027";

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
  const howTo = buildHowToJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Les 4 temps de la méthode d’Axion-IA.com",
    description: DESCRIPTION_META,
    steps: TEMPS.map((t, i) => ({
      name: t.nom,
      text: `${t.appui} ${t.detail}`,
      url: `${URL_PAGE}#temps-${i + 1}`,
    })),
  });
  return [page, article, howTo] as const;
}
