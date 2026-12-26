/**
 * Données structurées de « Recherche » v2027 : WebPage seule (+ BreadcrumbList par `FilAriane`). Le `SearchAction` du
 * `WebSite` global continue de pointer vers /fr/recherche?q= (non touché). Aucune requête saisie ici.
 */
import { buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export function jsonLdRecherche2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    speakable: { selectors: ["#hero-heading"] },
  });
}
