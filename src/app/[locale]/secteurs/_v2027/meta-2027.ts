/**
 * Métadonnées des pages Secteurs v2027 : MÊMES URL, canoniques et hreflang que les anciennes pages
 * (`buildProductMetadata`) ; titres et descriptions de FICHE-SEO. Le hub garde son titre déjà indexé.
 */
import type { Metadata } from "next";

import { SITE_URL, buildProductMetadata } from "@/lib/seo";

import { CHEMIN_SECTEURS, HUB, activiteParSlug, secteurParSlug } from "./contenu-2027";

const ROBOTS = {
  index: true,
  follow: true,
  "max-snippet": -1,
  "max-image-preview": "large",
  "max-video-preview": -1,
} as const;

/** Carte d'aperçu 1200 × 630 (maquettes : `27-secteurs/og/`, servie en statique), titre sans le suffixe du site. */
function carte(base: Metadata, fichier: string, alt: string, titre: string): Metadata {
  const image = {
    url: `${SITE_URL}/refonte/secteurs/og/${fichier}.jpg?v=2`,
    width: 1200,
    height: 630,
    alt,
  };
  return {
    ...base,
    robots: ROBOTS,
    openGraph: { ...base.openGraph, title: titre, siteName: "Axion-IA.com", images: [image] },
    twitter: { ...base.twitter, card: "summary_large_image", title: titre, images: [image.url] },
  };
}

export async function metaHub(): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_SECTEURS,
    title: HUB.titreMeta,
    description: HUB.descriptionMeta,
  });
  return {
    ...carte(
      base,
      "secteurs",
      "Carte d’aperçu : L’IA par secteur d’activité, Axion-IA.com",
      HUB.titreMeta.replace(/ · Axion-IA\.com$/, ""),
    ),
    title: { absolute: HUB.titreMeta },
  };
}

export async function metaSecteur(slug: string): Promise<Metadata> {
  const s = secteurParSlug(slug);
  if (!s) return {};
  const base = await buildProductMetadata({
    locale: "fr",
    path: `${CHEMIN_SECTEURS}/${s.slug}`,
    title: s.titreMeta,
    description: s.descriptionMeta,
  });
  return {
    ...carte(
      base,
      s.slug,
      `Carte d’aperçu : ${s.h1}, Axion-IA.com`,
      s.titreMeta.replace(/ · Axion-IA\.com$/, ""),
    ),
    title: { absolute: s.titreMeta },
  };
}

/** Longueurs plafonnées (résultats de recherche) : 60 signes pour le titre, 150 pour la description. */
const TITRE_MAX = 60;
const MARQUE = " · Axion-IA.com";

/** Titre propre à la page ; la marque n'est ajoutée que si elle tient dans les 60 signes. */
export function titreActivite(nomActivite: string, dans: string): string {
  const court = `${nomActivite} pour ${dans}`;
  return court.length + MARQUE.length <= TITRE_MAX ? `${court}${MARQUE}` : court;
}

/**
 * Gabarit secteur × activité : titre et description propres à la page, `noindex, follow` et canonique vers la fiche
 * secteur (FICHE-SEO : la fiche est la page à référencer, l'adresse croisée est en 301 vers elle).
 */
export async function metaActivite(slug: string, activite: string): Promise<Metadata> {
  const s = secteurParSlug(slug);
  const a = activiteParSlug(activite);
  if (!s || !a) return {};
  const titre = titreActivite(a.nom, s.dans);
  const description = `${a.appui} Pour ${s.dans}, partout en France.`;
  const base = await metaSecteur(slug);
  return {
    ...base,
    title: { absolute: titre },
    description,
    openGraph: { ...base.openGraph, title: titre, description },
    twitter: { ...base.twitter, title: titre, description },
    robots: { index: false, follow: true },
  };
}
