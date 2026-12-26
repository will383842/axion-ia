/**
 * Données structurées du Guide IA entreprise v2027 : WebPage (speakable), CreativeWork (PDF, 7 chapitres), FAQPage
 * (texte visible = JSON-LD), graphe des images de la page. Le BreadcrumbList est émis par `FilAriane`.
 * Tout vient des mêmes sources que le texte affiché ; aucune évaluation, aucun prix autre que 0 € (guide gratuit).
 */
import { urlGuideIa } from "@/content/guide-ia";
import { imageObjectCarte } from "@/lib/images/cartes";
import {
  buildFaqJsonLd,
  buildPageImageGraphJsonLd,
  buildPrimaryImageOfPage,
  buildWebPageJsonLd,
  SITE_URL,
} from "@/lib/seo";

import {
  CHAPITRES,
  CHEMIN,
  COUVERTURE_GUIDE,
  DATE_MAJ_ISO,
  DESCRIPTION_META,
  FAQ_VISIBLES,
  NOM,
  PAGES,
  TITRE_META,
} from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdGuideIa2027() {
  const imagePrincipale = buildPrimaryImageOfPage(CHEMIN);

  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    ...(imagePrincipale ? { extra: { primaryImageOfPage: imagePrincipale } } : {}),
  });

  const guide = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "@id": `${URL_PAGE}#guide`,
    name: `${NOM} · ${PAGES} pages`,
    alternateName: "Guide IA entreprise 2026",
    description: DESCRIPTION_META,
    inLanguage: "fr",
    url: URL_PAGE,
    image: [`${SITE_URL}${COUVERTURE_GUIDE.src}`, imageObjectCarte("guide-ia", SITE_URL)],
    publisher: { "@id": `${SITE_URL}/#organization` },
    author: { "@id": `${SITE_URL}/#organization` },
    datePublished: "2026-09",
    version: "1",
    numberOfPages: PAGES,
    isAccessibleForFree: true,
    encodingFormat: "application/pdf",
    audience: {
      "@type": "BusinessAudience",
      audienceType: "Dirigeants et responsables d’entreprises, d’associations et de collectivités",
    },
    associatedMedia: {
      "@type": "MediaObject",
      contentUrl: urlGuideIa(SITE_URL),
      encodingFormat: "application/pdf",
    },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      seller: { "@id": `${SITE_URL}/#organization` },
    },
    hasPart: CHAPITRES.map((c, i) => ({
      "@type": "Chapter",
      position: i + 1,
      name: c.titre,
      pageStart: c.page,
      pageEnd: c.fin,
      pagination: `${c.page}-${c.fin}`,
      isPartOf: { "@id": `${URL_PAGE}#guide` },
    })),
  };

  const faq = buildFaqJsonLd({
    items: FAQ_VISIBLES.map((f) => ({ question: f.q, answer: f.r })),
    authorId: `${SITE_URL}/#organization`,
    dateModified: DATE_MAJ_ISO,
  });

  return [
    webPage,
    guide,
    faq,
    // Les nœuds de l'image, à plat : un `@graph` dans un `@graph` n'est pas lu.
    ...(buildPageImageGraphJsonLd({ locale: "fr", path: CHEMIN })?.["@graph"] ?? []),
  ] as const;
}
