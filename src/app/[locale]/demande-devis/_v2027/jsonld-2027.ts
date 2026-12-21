/**
 * Données structurées de « Demande de devis » v2027 : WebPage (speakable) ; FAQPage et BreadcrumbList viennent de `Faq` et
 * `FilAriane`. ⛔ `OrderAction` et `Order` retirés : ils déclaraient une commande qui n'existe pas.
 */
import { buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, NOM_JSONLD } from "./contenu-2027";

export function jsonLdDemandeDevis2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: NOM_JSONLD,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
}
