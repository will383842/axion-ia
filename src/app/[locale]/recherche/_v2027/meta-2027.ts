/**
 * Métadonnées de « Recherche » v2027 : `noindex, follow` GARDÉ (comme l'ancienne page ; hors sitemap, non bloquée par
 * `robots.txt` pour que le `noindex` reste lisible). Alternates fr/en gardés. La requête n'entre jamais ici.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaRecherche2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: "/recherche", en: "/search" },
  });
  return { ...meta, robots: { index: false, follow: true } };
}
