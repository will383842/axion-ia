/**
 * Données structurées de À propos v2027 : AboutPage (speakable ; `mainEntity` et `about` = Organization par `@id`),
 * Person du fondateur et LocalBusiness racine (pays seul), comme l'ancienne page : ces deux nœuds ne sont émis QUE
 * sur `/a-propos` (décision du 08/11/2026 : aucune adresse de siège). Le BreadcrumbList vient de `FilAriane`, la
 * FAQPage de `Faq` (même liste que le texte visible).
 */
import { FOUNDER } from "@/lib/brand";
import {
  SITE_URL,
  buildLocalBusinessJsonLd,
  buildPersonJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

const URL_PAGE = `${SITE_URL}/fr${CHEMIN}`;

export function jsonLdAPropos2027() {
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    type: "AboutPage",
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    mainEntity: { "@id": `${SITE_URL}/#organization` },
    about: { "@id": `${SITE_URL}/#organization` },
  });
  const personne = buildPersonJsonLd({ locale: "fr" });
  const entreprise = buildLocalBusinessJsonLd({
    locale: "fr",
    path: CHEMIN,
    name: "Axion-IA.com, start-up française de l’IA en entreprise",
    description: `Axion-IA.com est une start-up française de l’IA en entreprise, fondée par ${FOUNDER.fullName}. Ses équipes interviennent partout en France auprès des entreprises, associations et collectivités.`,
    areaServed: { type: "AdministrativeArea", name: "France" },
    address: { country: "FR" },
  });
  return [page, personne, entreprise] as const;
}
