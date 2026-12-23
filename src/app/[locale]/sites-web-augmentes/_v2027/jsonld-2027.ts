/**
 * Données structurées de Sites web IA v2027. Le BreadcrumbList est émis par `FilAriane` ; `Organization`, `WebSite`
 * et `Person` restent au layout. Aucun `Offer` ni `AggregateRating` : « sur devis », aucun avis.
 * Le texte de FAQ et d'étapes est celui de l'écran (même liste → même JSON-LD).
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import {
  SITE_EDITORIAL_DATE,
  SITE_URL,
  buildCollectionPageJsonLd,
  buildFaqJsonLd,
  buildHowToJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";

import {
  CHEMIN_HUB,
  DATE_MAJ_ISO,
  HUB_DESCRIPTION_META,
  HUB_ETAPES,
  HUB_TITRE_META,
  META_PAGES,
  SLUGS_GABARIT,
  faqHub,
  nomCourt,
  type PageSiteWeb,
  type QuestionSw,
} from "./contenu-2027";

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const urlHub = `${SITE_URL}/fr${CHEMIN_HUB}`;
export const SERVICE_HUB_ID = `${urlHub}#service`;
const sansMarque = (t: string): string => t.replace(/ · Axion-IA\.com$/, "");

function faqNoeud(path: string, questions: ReadonlyArray<QuestionSw>, pageId: string) {
  return {
    ...buildFaqJsonLd({
      items: questions.map((x) => ({ question: x.q, answer: x.r })),
      authorId: FOUNDER_PERSON_ID,
      speakable: false,
      dateModified: DATE_MAJ_ISO,
    }),
    "@id": `${SITE_URL}/fr${path}#faq`,
    isPartOf: { "@id": pageId },
  };
}

/** Hub : CollectionPage, Service, ItemList (13 pages), HowTo (4 étapes), FAQPage. */
export function jsonLdHub2027() {
  const pageId = `${urlHub}#webpage`;
  const webPage = buildCollectionPageJsonLd({
    locale: "fr",
    path: CHEMIN_HUB,
    id: pageId,
    name: sansMarque(HUB_TITRE_META),
    description: HUB_DESCRIPTION_META,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    about: { "@id": SERVICE_HUB_ID },
    breadcrumb: { "@id": `${urlHub}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    mainEntity: { "@id": `${urlHub}#liste` },
  });
  const service = buildServiceJsonLd({
    locale: "fr",
    path: CHEMIN_HUB,
    id: SERVICE_HUB_ID,
    name: "Sites web IA : un assistant sur votre site",
    description:
      "Axion-IA.com ajoute à votre site web un assistant IA qui répond à vos visiteurs avec vos contenus, une recherche qui comprend, des recommandations et une personnalisation. Sans refonte, sur devis.",
    serviceType: "Ajout d’un assistant IA à un site web",
    areasServed: [{ type: "Country", name: "France" }],
    providerId: ORGANIZATION_ID,
    audience: { audienceType: "Entreprises, associations, collectivités et administrations" },
    mainEntityOfPageId: pageId,
  });
  const liste = {
    ...buildItemListJsonLd({
      locale: "fr",
      path: CHEMIN_HUB,
      name: "Les pages Sites web IA d’Axion-IA.com",
      items: SLUGS_GABARIT.map((slug, i) => ({
        position: i + 1,
        name: nomCourt(slug),
        url: `${urlHub}/${slug}`,
      })),
    }),
    "@id": `${urlHub}#liste`,
  };
  const howTo = {
    ...buildHowToJsonLd({
      locale: "fr",
      path: CHEMIN_HUB,
      name: "Ajouter un assistant IA à son site web avec Axion-IA.com",
      description:
        "Les quatre étapes pour ajouter un assistant IA à un site web existant, sans le refaire.",
      steps: HUB_ETAPES.map((e) => ({ name: e.titre, text: e.texte })),
    }),
    "@id": `${urlHub}#howto`,
  };
  return [webPage, service, liste, howTo, faqNoeud(CHEMIN_HUB, faqHub(), pageId)] as const;
}

/** Sous-page du gabarit : WebPage, Service (lié au hub), HowTo, FAQPage. Titre et description : ceux de la page actuelle. */
export function jsonLdPage2027(p: PageSiteWeb) {
  const chemin = `${CHEMIN_HUB}/${p.slug}`;
  const url = `${SITE_URL}/fr${chemin}`;
  const meta = META_PAGES[p.slug];
  const pageId = `${url}#webpage`;
  const serviceId = `${url}#service`;
  const webPage = buildWebPageJsonLd({
    locale: "fr",
    path: chemin,
    id: pageId,
    name: sansMarque(meta.titre),
    description: meta.description,
    datePublished: SITE_EDITORIAL_DATE,
    dateModified: DATE_MAJ_ISO,
    about: { "@id": serviceId },
    breadcrumb: { "@id": `${url}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    mainEntity: { "@id": serviceId },
  });
  const service = buildServiceJsonLd({
    locale: "fr",
    path: chemin,
    id: serviceId,
    name: `Assistant IA : ${p.nom}`,
    description: meta.description,
    serviceType: "Ajout d’un assistant IA à un site web",
    areasServed: [{ type: "Country", name: "France" }],
    providerId: ORGANIZATION_ID,
    audience: { audienceType: "Entreprises, associations, collectivités et administrations" },
    mainEntityOfPageId: pageId,
  });
  const howTo = {
    ...buildHowToJsonLd({
      locale: "fr",
      path: chemin,
      name: `Ajouter un assistant IA à son site : ${p.nom}, avec Axion-IA.com`,
      description: `Les quatre étapes pour ajouter l’IA à votre site (${p.nom}) avec Axion-IA.com.`,
      steps: p.etapes.map((e) => ({ name: e.titre, text: e.texte })),
    }),
    "@id": `${url}#howto`,
  };
  return [
    webPage,
    { ...service, isRelatedTo: { "@id": SERVICE_HUB_ID } },
    howTo,
    faqNoeud(chemin, p.faq, pageId),
  ] as const;
}
