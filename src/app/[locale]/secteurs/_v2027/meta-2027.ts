/**
 * Métadonnées des pages Secteurs v2027 : MÊMES URL, canoniques et hreflang que les anciennes pages
 * (`buildProductMetadata`) ; titres et descriptions de FICHE-SEO. Le hub garde son titre déjà indexé.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_SECTEURS, HUB, secteurParSlug } from "./contenu-2027";

export async function metaHub(): Promise<Metadata> {
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: CHEMIN_SECTEURS,
      title: HUB.titreMeta,
      description: HUB.descriptionMeta,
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
    })),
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
