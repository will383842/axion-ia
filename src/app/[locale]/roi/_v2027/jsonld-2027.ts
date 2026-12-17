/**
 * Données structurées du Simulateur de gains v2027 : WebPage (speakable), WebApplication (gratuite), FAQPage (texte visible
 * = JSON-LD), ItemList des secteurs (liens visibles de la page). Le BreadcrumbList est émis par `FilAriane`.
 * ⛔ AUCUN chiffre de résultat. `primaryImageOfPage` et le graphe d'images sont omis : la photo d'ambiance de l'ancienne
 * page n'est plus affichée (charte : visuels explicatifs) et on ne déclare jamais une image absente de la page.
 */
import { AUTOMATABLE_TASKS } from "@/content/roi/model/tasks";
import { CLIENT_SECTORS } from "@/content/sectors";
import {
  buildFaqSpeakableJsonLd,
  buildItemListJsonLd,
  buildWebPageJsonLd,
  SITE_URL,
} from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, FAQ, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdSimulateur2027() {
  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });

  const application = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${URL_PAGE}#simulateur`,
    name: "Simulateur de gains IA",
    url: URL_PAGE,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    browserRequirements: "Navigateur récent",
    inLanguage: "fr",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    provider: { "@id": `${SITE_URL}/#organization` },
    description:
      "Établit un diagnostic à partir des volumes déclarés d’une entreprise et produit un rapport nominatif : premières tâches à automatiser classées par rapport gain/effort, temps et argent estimés avec fourchette, feuille de route en trois vagues et limites assumées. Estimation, ni devis, ni audit.",
    featureList: [
      "Questionnaire adaptatif, répondu par tranches",
      `Référentiel de ${AUTOMATABLE_TASKS.length} tâches automatisables`,
      "Classement des priorités par rapport gain / effort",
      "Feuille de route en trois vagues",
      "Fourchette basse et haute par niveau de confiance",
      "Rapport partageable par lien permanent",
    ],
  };

  const faq = buildFaqSpeakableJsonLd({
    items: FAQ.map((f) => ({ question: f.q, answer: f.r })),
    dateModified: DATE_MAJ_ISO,
  });

  const secteurs = buildItemListJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Gains de temps IA estimés par secteur d’activité",
    items: CLIENT_SECTORS.map((s, i) => ({
      position: i + 1,
      name: s.labelFr,
      url: `${SITE_URL}/fr/secteurs/${s.slug}`,
      description: `Gains de temps IA pour ${s.fullFr}.`,
    })),
  });

  return [webPage, application, faq, secteurs] as const;
}
