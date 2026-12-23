/**
 * Données structurées du parcours v2027 : WebPage et Service (rebranché : l'ancienne page en émettait un). BreadcrumbList
 * par `FilAriane`, FAQPage par `Faq` (texte identique à l'écran). Aucune durée, aucun prix, aucun avis. Le Service ne
 * reprend PAS l'ancien nom (nom interne, interdit en public) ; sa description est l'« En bref » visible.
 */
import { SITE_EDITORIAL_DATE, SITE_URL, buildServiceJsonLd, buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN_APPEL, DATE_MAJ_ISO, DESCRIPTION_META, EN_BREF, TITRE_META } from "./contenu-2027";

const URL_APPEL = `${SITE_URL}/fr${CHEMIN_APPEL}`;
export const APPEL_SERVICE_ID = `${URL_APPEL}#service`;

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
      about: { "@id": APPEL_SERVICE_ID },
    }),
    buildServiceJsonLd({
      locale: "fr",
      path: CHEMIN_APPEL,
      id: APPEL_SERVICE_ID,
      name: "Premier échange avec Axion-IA.com",
      description: EN_BREF,
      serviceType: "Premier échange gratuit, en visio ou par téléphone",
      areasServed: [{ type: "Country", name: "France" }],
      dateModified: DATE_MAJ_ISO,
      providerId: `${SITE_URL}/#organization`,
      mainEntityOfPageId: `${URL_APPEL}#webpage`,
    }),
  ] as const;
}
