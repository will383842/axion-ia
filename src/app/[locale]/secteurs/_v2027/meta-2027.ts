/**
 * Métadonnées des pages Secteurs v2027 : MÊMES URL, canoniques et hreflang que les anciennes pages
 * (`buildProductMetadata`) ; titres et descriptions de FICHE-SEO. Le hub garde son titre déjà indexé.
 */
import type { Metadata } from "next";

import { SITE_URL, buildProductMetadata } from "@/lib/seo";

import { CHEMIN_SECTEURS, HUB, secteurParSlug } from "./contenu-2027";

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
    url: `${SITE_URL}/refonte/secteurs/og/${fichier}.jpg`,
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

/** Gabarit secteur × activité : `noindex, follow` (FICHE-SEO), canonique vers la fiche secteur. */
export async function metaActivite(slug: string): Promise<Metadata> {
  const s = secteurParSlug(slug);
  if (!s) return {};
  const base = await metaSecteur(slug);
  return { ...base, robots: { index: false, follow: true } };
}
