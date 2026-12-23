import { buildWebPageJsonLd, SITE_URL } from "@/lib/seo";
import {
  STUDY_LICENSE_URL,
  STUDY_MEASUREMENT_TECHNIQUE,
  STUDY_NAME_FR,
  STUDY_TEMPORAL_COVERAGE,
  STUDY_VARIABLES_MEASURED,
} from "@/content/observatoire/study";
import { DESCRIPTION_OBSERVATOIRE_2027, MAJ_OBSERVATOIRE_2027 } from "./contenu-2027";

/** La date que la page montre dans son `<time>` (audit S5 : date visible = `dateModified`). */
const DATE_MODIFIEE = new Date(MAJ_OBSERVATOIRE_2027).toISOString();

const CSV_URL = `${SITE_URL}/api/observatoire/export-csv`;
const JSON_URL = `${SITE_URL}/api/observatoire/export-json`;

/**
 * WebPage + Dataset (mêmes `@id`, licence, couverture et exports que l'ancienne page). `variableMeasured` est remis :
 * la liste est VISIBLE sur la page (section « Méthode et limites »). Fil d'Ariane et FAQ : socle.
 */
export function jsonLdObservatoire2027(total: number) {
  const url = `${SITE_URL}/fr/observatoire-ia`;
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: "/observatoire-ia",
      id: url,
      name: STUDY_NAME_FR,
      description: DESCRIPTION_OBSERVATOIRE_2027,
      dateModified: DATE_MODIFIEE,
      isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
      speakable: { selectors: ["h1", "[data-en-bref]"] },
      about: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Axion-IA.com",
        url: SITE_URL,
      },
    }),
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      "@id": `${url}#dataset`,
      name: STUDY_NAME_FR,
      description: DESCRIPTION_OBSERVATOIRE_2027,
      url,
      identifier: url,
      inLanguage: "fr",
      isAccessibleForFree: true,
      license: STUDY_LICENSE_URL,
      creativeWorkStatus: "Published",
      temporalCoverage: STUDY_TEMPORAL_COVERAGE,
      spatialCoverage: "France",
      variableMeasured: [...STUDY_VARIABLES_MEASURED],
      measurementTechnique: STUDY_MEASUREMENT_TECHNIQUE,
      dateModified: DATE_MODIFIEE,
      creator: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Axion-IA.com",
        url: SITE_URL,
      },
      publisher: {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "Axion-IA.com",
        url: SITE_URL,
      },
      ...(total > 0 ? { numberOfItems: total } : {}),
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "text/csv",
          contentUrl: CSV_URL,
          name: `${STUDY_NAME_FR} — CSV`,
        },
        {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: JSON_URL,
          name: `${STUDY_NAME_FR} — JSON`,
        },
      ],
    },
  ];
}
