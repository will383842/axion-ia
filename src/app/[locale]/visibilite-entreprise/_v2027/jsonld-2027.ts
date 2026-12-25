/** « Visibilité entreprise » v2027 : CollectionPage (speakable). `ItemList` d'une seule entrée retiré (aucune valeur). FAQPage et BreadcrumbList : `Faq`, `FilAriane`. */
import { buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export function jsonLdVisibilite2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    type: "CollectionPage",
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
}
