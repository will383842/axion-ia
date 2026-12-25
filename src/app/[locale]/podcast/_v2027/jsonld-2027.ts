/** « Podcast dirigeants » v2027 : WebPage (speakable). FAQPage et BreadcrumbList viennent de `Faq` et `FilAriane`. Aucun VideoObject (pas de vidéo publiée). */
import { buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, NOM_JSONLD } from "./contenu-2027";

export function jsonLdPodcast2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: NOM_JSONLD,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
}
