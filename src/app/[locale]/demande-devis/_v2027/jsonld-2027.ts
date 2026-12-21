/**
 * Données structurées de « Demande de devis » v2027 : WebPage + FAQPage (par `Faq`, texte visible mot pour mot) +
 * BreadcrumbList (par `FilAriane`). ⛔ Retirés : `OrderAction` et `Order` (ils déclaraient une commande qui n'existe pas).
 */
import { buildWebPageJsonLd } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META } from "./contenu-2027";

export function jsonLdDemandeDevis2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Demande de devis",
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
}
