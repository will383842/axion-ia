/**
 * Données structurées de la Transparence IA v2027 : WebPage (speakable : H1 et questions), comme l'ancienne page
 * (`datePublished` du hub conservé, sujet « transparence du règlement européen sur l'IA »). Le BreadcrumbList vient de
 * `FilAriane`, la FAQPage de `Faq` (même liste que le texte visible). Pas de `Organization` redéclarée.
 */
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdTransparence2027() {
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    inLanguage: "fr-FR",
    datePublished: "2026-05-18",
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    about: { "@type": "Thing", name: "Transparence du règlement européen sur l’IA, article 50" },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]", "[data-faq-q]"] },
  });
  return [page] as const;
}
