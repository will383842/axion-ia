/**
 * Données structurées du Score v2027 : `WebApplication` (conservé de l'ancienne page) + `WebPage` (speakable sur le
 * titre et le bloc « En bref »). FAQPage et BreadcrumbList sont émis par `Faq` et `FilAriane` (texte visible mot pour mot).
 */
import { SCORE_VERSION } from "@/lib/score-ia-pme/formule";
import { buildWebPageJsonLd, SITE_URL } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, NOM_PUBLIC } from "./contenu-2027";

export function jsonLdDiagnostic2027(): Array<Record<string, unknown>> {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: NOM_PUBLIC,
      url: `${SITE_URL}/fr${CHEMIN}`,
      description: DESCRIPTION_META,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "fr-FR",
      softwareVersion: SCORE_VERSION,
      isAccessibleForFree: true,
      provider: { "@id": `${SITE_URL}/#organization` },
    },
    buildWebPageJsonLd({
      locale: "fr",
      path: CHEMIN,
      name: NOM_PUBLIC,
      description: DESCRIPTION_META,
      dateModified: DATE_MAJ_ISO,
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }) as Record<string, unknown>,
  ];
}
