/**
 * Données structurées des pages Secteurs v2027, reprises des maquettes (27-secteurs, `build.py`).
 * Hub : CollectionPage (speakable) + ItemList (10) + FAQPage + BreadcrumbList + ImageObject (les 10 photos des
 * vignettes, lues au manifeste `page-images.ts`, avec leur licence et leur crédit). Fiche : Service + WebPage
 * (speakable) + ItemList (5 tâches) + FAQPage + BreadcrumbList, sans ImageObject. Le FAQPage est construit depuis les
 * MÊMES chaînes que le texte affiché.
 */
import { buildBreadcrumbNode } from "@/lib/seo/breadcrumb-node";
import { buildPageImageGraphJsonLd, SITE_URL } from "@/lib/seo";

import {
  CHEMIN_SECTEURS,
  DATE_MAJ_ISO,
  HUB,
  SECTEURS_2027,
  type Secteur2027,
} from "./contenu-2027";

const url = (chemin: string) => `${SITE_URL}/fr${chemin}`;
const SELECTEURS = ["#hero-heading", "[data-en-bref]"];
const ORG = { "@id": `${SITE_URL}/#organization` };
const SITE = { "@id": `${SITE_URL}/#website` };

type Question = { readonly q: string; readonly r: string };

const faqPage = (id: string, questions: readonly Question[]) => ({
  "@type": "FAQPage",
  "@id": `${id}#faq`,
  mainEntity: questions.map((x) => ({
    "@type": "Question",
    name: x.q,
    acceptedAnswer: { "@type": "Answer", text: x.r },
  })),
});

const fil = (items: ReadonlyArray<{ name: string; url: string }>) =>
  buildBreadcrumbNode([{ name: "Accueil", url: `${SITE_URL}/fr` }, ...items]);

const sansTitreSite = (t: string) => t.replace(/ · Axion-IA\.com$/, "");

export function jsonLdHub() {
  const u = url(CHEMIN_SECTEURS);
  const images = buildPageImageGraphJsonLd({ locale: "fr", path: CHEMIN_SECTEURS });
  return [
    {
      "@type": "CollectionPage",
      "@id": `${u}#webpage`,
      url: u,
      name: sansTitreSite(HUB.titreMeta),
      description: HUB.enBref,
      inLanguage: "fr-FR",
      isPartOf: SITE,
      about: ORG,
      publisher: ORG,
      breadcrumb: { "@id": `${u}#breadcrumb` },
      dateModified: DATE_MAJ_ISO,
      mainEntity: { "@id": `${u}#secteurs` },
      speakable: { "@type": "SpeakableSpecification", cssSelector: SELECTEURS },
    },
    {
      "@type": "ItemList",
      "@id": `${u}#secteurs`,
      name: "Secteurs d’activité couverts par Axion-IA.com",
      itemListOrder: "https://schema.org/ItemListUnordered",
      numberOfItems: SECTEURS_2027.length,
      itemListElement: SECTEURS_2027.map((s, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: s.label,
        url: url(`${CHEMIN_SECTEURS}/${s.slug}`),
        description: `Exemple : ${s.exemple.toLowerCase()}.`,
      })),
    },
    faqPage(u, HUB.faq),
    fil([{ name: "Secteurs", url: u }]),
    ...(images?.["@graph"] ?? []),
  ];
}

export function jsonLdSecteur(s: Secteur2027) {
  const u = url(`${CHEMIN_SECTEURS}/${s.slug}`);
  const nom = sansTitreSite(s.titreMeta);
  return [
    {
      "@type": "Service",
      "@id": `${u}#service`,
      name: nom,
      description: s.descriptionMeta,
      serviceType: `Conseil et formation à l’IA, secteur ${s.mid}`,
      provider: ORG,
      areaServed: { "@type": "Country", name: "France" },
      url: u,
      audience: { "@type": "BusinessAudience", audienceType: s.audience },
    },
    {
      "@type": "WebPage",
      "@id": `${u}#webpage`,
      url: u,
      name: nom,
      description: s.descriptionMeta,
      inLanguage: "fr-FR",
      isPartOf: SITE,
      about: { "@id": `${u}#service` },
      publisher: ORG,
      author: ORG,
      breadcrumb: { "@id": `${u}#breadcrumb` },
      dateModified: DATE_MAJ_ISO,
      speakable: { "@type": "SpeakableSpecification", cssSelector: SELECTEURS },
    },
    {
      "@type": "ItemList",
      "@id": `${u}#taches`,
      name: `Tâches préparées par l’IA : ${s.label}`,
      itemListOrder: "https://schema.org/ItemListUnordered",
      itemListElement: s.taches.map((t, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: t.titre,
        description: `${t.avant}. ${t.apres}`,
      })),
    },
    faqPage(u, s.faq),
    fil([
      { name: "Secteurs", url: url(CHEMIN_SECTEURS) },
      { name: s.label, url: u },
    ]),
  ];
}

/** Secteur × activité : le fil d'Ariane seulement (page `noindex`, canonique vers la fiche ; aucun FAQPage). */
export function jsonLdActivite(s: Secteur2027, a: { readonly slug: string; readonly nom: string }) {
  const u = url(`${CHEMIN_SECTEURS}/${s.slug}`);
  return [
    fil([
      { name: "Secteurs", url: url(CHEMIN_SECTEURS) },
      { name: s.label, url: u },
      { name: a.nom, url: `${u}/${a.slug}` },
    ]),
  ];
}
