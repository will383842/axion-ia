/**
 * Données structurées des pages Secteurs v2027. Hub : CollectionPage + ItemList des dix secteurs (le FAQPage est émis
 * par `FaqSc`, depuis le texte visible ; le BreadcrumbList par `Fil`). Fiche : Service + WebPage (speakable) +
 * ItemList des tâches (le FAQPage et le BreadcrumbList sont émis par leurs composants). Aucun ImageObject : les
 * photos de banque attendent la décision D-A0 de Williams (FICHE-SEO). Secteur × activité : fil d'Ariane seulement.
 */
import {
  SITE_URL,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";

import {
  CHEMIN_SECTEURS,
  DATE_MAJ_ISO,
  HUB,
  SECTEURS_2027,
  type Secteur2027,
} from "./contenu-2027";

const url = (chemin: string) => `${SITE_URL}/fr${chemin}`;
const SELECTEURS = ["#hero-heading", "[data-en-bref]"];

export function jsonLdHub() {
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: CHEMIN_SECTEURS,
      name: HUB.titreMeta,
      description: HUB.enBref,
      dateModified: DATE_MAJ_ISO,
      breadcrumb: { "@id": `${url(CHEMIN_SECTEURS)}#breadcrumb` },
      speakable: { selectors: SELECTEURS },
    }),
    buildItemListJsonLd({
      locale: "fr",
      path: CHEMIN_SECTEURS,
      name: "Secteurs d’activité couverts par Axion-IA.com",
      items: SECTEURS_2027.map((s, i) => ({
        position: i + 1,
        name: s.label,
        url: url(`${CHEMIN_SECTEURS}/${s.slug}`),
        description: `Exemple : ${s.exemple.charAt(0).toLowerCase()}${s.exemple.slice(1)}.`,
      })),
    }),
  ];
}

export function jsonLdSecteur(s: Secteur2027) {
  const chemin = `${CHEMIN_SECTEURS}/${s.slug}`;
  const nom = s.titreMeta.replace(/ · Axion-IA\.com$/, "");
  return [
    buildServiceJsonLd({
      locale: "fr",
      path: chemin,
      name: nom,
      description: s.descriptionMeta,
      serviceType: `Conseil et formation à l’IA, secteur ${s.mid}`,
    }),
    buildWebPageJsonLd({
      locale: "fr",
      path: chemin,
      name: nom,
      description: s.descriptionMeta,
      dateModified: DATE_MAJ_ISO,
      breadcrumb: { "@id": `${url(chemin)}#breadcrumb` },
      speakable: { selectors: SELECTEURS },
    }),
    buildItemListJsonld(s, chemin),
  ];
}

function buildItemListJsonld(s: Secteur2027, chemin: string) {
  return buildItemListJsonLd({
    locale: "fr",
    path: chemin,
    name: `Tâches préparées par l’IA : ${s.label}`,
    items: s.taches.map((t, i) => ({
      position: i + 1,
      name: t.titre,
      url: `${url(chemin)}#taches`,
      description: `${t.avant}. ${t.apres}`,
    })),
  });
}
