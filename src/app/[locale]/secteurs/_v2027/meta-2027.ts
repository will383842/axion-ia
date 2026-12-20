/**
 * Métadonnées des pages Secteurs v2027 : MÊMES URL, canoniques et hreflang que les anciennes pages
 * (`buildProductMetadata`) ; titres et descriptions de FICHE-SEO. Le hub garde son titre déjà indexé.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import {
  CHEMIN_SECTEURS,
  HUB,
  activiteParSlug,
  secteurParSlug,
  titreActivite,
} from "./contenu-2027";

export async function metaHub(): Promise<Metadata> {
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: CHEMIN_SECTEURS,
      title: HUB.titreMeta,
      description: HUB.descriptionMeta,
      ogImage: "/og/secteurs.jpg",
      ogImageWidth: 1200,
      ogImageHeight: 630,
      ogImageAlt: "Carte d’aperçu : L’IA par secteur d’activité, Axion-IA.com",
    })),
    title: { absolute: HUB.titreMeta },
  };
}

export async function metaSecteur(slug: string): Promise<Metadata> {
  const s = secteurParSlug(slug);
  if (!s) return {};
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: `${CHEMIN_SECTEURS}/${s.slug}`,
      title: s.titreMeta,
      description: s.descriptionMeta,
      ogImage: `/og/secteurs/${s.slug}.jpg`,
      ogImageWidth: 1200,
      ogImageHeight: 630,
      ogImageAlt: `Carte d’aperçu : ${s.h1}, Axion-IA.com`,
    })),
    title: { absolute: s.titreMeta },
  };
}

/** Gabarit secteur × activité : `noindex, follow` (FICHE-SEO), canonique vers la fiche secteur. */
export async function metaActivite(slug: string, activite?: string): Promise<Metadata> {
  const s = secteurParSlug(slug);
  if (!s) return {};
  const base = await metaSecteur(slug);
  const a = activite ? activiteParSlug(activite) : undefined;
  if (!a) return { ...base, robots: { index: false, follow: true } };
  const titre = `${a.nom} : ${s.mid} · Axion-IA.com`;
  const description = `${a.nom} en ${s.mid} : vos équipes apprennent l’IA sur leurs propres tâches, dans vos locaux, partout en France. L’IA prépare, vous validez.`;
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: `${CHEMIN_SECTEURS}/${s.slug}`,
      title: titre,
      description,
      ogImage: `/og/secteurs/${s.slug}.jpg`,
      ogImageWidth: 1200,
      ogImageHeight: 630,
      ogImageAlt: `Carte d’aperçu : ${titreActivite(a.nom, s.dans)}, Axion-IA.com`,
    })),
    title: { absolute: titre },
    robots: { index: false, follow: true },
  };
}
