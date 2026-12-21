/** Données structurées de « Podcast dirigeants » v2027 : WebPage (+ fil d'Ariane par `buildWebPageJsonLd`) ; le FAQPage vient de `Faq`. */
import { buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, NOM_FIL } from "./contenu-2027";

export function jsonLdPodcast2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: NOM_FIL,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
}
