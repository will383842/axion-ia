/**
 * Données structurées de « Nous écrire » v2027 : ContactPage (ContactPoint par e-mail, FR) + FAQPage (par `Faq`, texte
 * visible mot pour mot) + BreadcrumbList (par `FilAriane`). Aucune entité `Organization` redéclarée (référence @id).
 * ⛔ Retirés de l'ancienne version : horaires (absents du texte visible), anglais, « EU », phrase « données stockées en UE ».
 * `telephone` seulement si un numéro public est configuré (même condition que l'`Organization` globale).
 */
import { env } from "@/env";
import { buildWebPageJsonLd, SITE_URL } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META } from "./contenu-2027";

export function jsonLdContact2027() {
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Contact Axion-IA.com",
    type: "ContactPage",
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    mainEntity: {
      "@type": "ContactPoint",
      contactType: "Service client",
      email: "contact@axion-ia.com",
      ...(env.COMPANY_PHONE ? { telephone: env.COMPANY_PHONE } : {}),
      url: `${SITE_URL}/fr${CHEMIN}`,
      availableLanguage: "French",
      areaServed: "FR",
    },
  });
}
