/**
 * Données structurées du « Score IA TPE-PME » v2027 : WebApplication (conservée de l'ancienne page, gratuite, fournie par
 * l'organisation) + WebPage (speakable). FAQPage et BreadcrumbList viennent de `Faq` et `FilAriane`.
 */
import { buildWebPageJsonLd, SITE_URL } from "@/lib/seo";
import { SCORE_VERSION } from "@/lib/score-ia-pme/formule";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, NOM, TITRE_META } from "./contenu-2027";

export function jsonLdDiagnostic2027(): Array<Record<string, unknown>> {
  return [
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/fr${CHEMIN}#app`,
      name: NOM,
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
      name: TITRE_META,
      description: DESCRIPTION_META,
      dateModified: DATE_MAJ_ISO,
      speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    }),
  ];
}
