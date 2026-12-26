/**
 * Données structurées du Tour France IA v2027 : WebPage (image principale, speakable, fil d'Ariane), Service et
 * BreadcrumbList. Le FAQPage vient du composant `Faq`. Par rapport à l'ancienne page : plus de prix à zéro ni de public
 * daté dans le Service (le texte visible ne les dit plus) ; aucun HowTo.
 */
import { NOM_ENTITE_JSONLD } from "@/lib/brand";
import { imageObjectCarte } from "@/lib/images/cartes";
import { buildBreadcrumbNode } from "@/lib/seo/breadcrumb-node";
import { SITE_URL } from "@/lib/site-url";

import { FIL_DU_TOUR } from "../jsonld";
import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, HERO, SURTITRE, TITRE_META } from "./contenu-2027";

export function jsonLdTour2027(): ReadonlyArray<Record<string, unknown>> {
  const url = `${SITE_URL}${CHEMIN}`;
  const organisation = {
    "@id": `${SITE_URL}/#organization`,
    name: NOM_ENTITE_JSONLD,
    url: SITE_URL,
  };
  return [
    {
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: TITRE_META,
      description: DESCRIPTION_META,
      inLanguage: "fr-FR",
      dateModified: DATE_MAJ_ISO,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: organisation,
      about: { "@id": `${url}#tour` },
      primaryImageOfPage: imageObjectCarte("tour-france-ia", SITE_URL),
      breadcrumb: { "@id": `${url}#breadcrumb` },
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: ["#lp-h1", "[data-en-bref]"],
      },
    },
    {
      "@type": "Service",
      "@id": `${url}#tour`,
      name: SURTITRE,
      serviceType: "Audit et formation en intelligence artificielle pour les entreprises",
      description: HERO.enBref,
      url,
      provider: organisation,
      areaServed: { "@type": "Country", name: "France" },
    },
    buildBreadcrumbNode(FIL_DU_TOUR),
  ];
}
