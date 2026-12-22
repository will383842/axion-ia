/** Données structurées du parcours v2027 : WebPage seulement. BreadcrumbList par `FilAriane`, FAQPage par `Faq` (texte identique à l'écran). Aucune durée, aucun avis. */
import { SITE_EDITORIAL_DATE, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN_APPEL, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export function jsonLdAppel2027() {
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: CHEMIN_APPEL,
      name: TITRE_META,
      description: DESCRIPTION_META,
      datePublished: SITE_EDITORIAL_DATE,
      dateModified: DATE_MAJ_ISO,
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }),
  ] as const;
}
