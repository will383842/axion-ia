import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { CHEMIN_RUBRIQUES, DESCRIPTION_META_RUBRIQUES, TITRE_META_RUBRIQUES } from "./contenu-2027";

/** Même adresse que l'ancienne page ; `noindex, follow` si aucun article (comme avant). */
export async function metaCategories2027(vide: boolean): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_RUBRIQUES,
    title: TITRE_META_RUBRIQUES,
    description: DESCRIPTION_META_RUBRIQUES,
    rssFeed: "/fr/blog/feed.xml",
  });
  return vide ? { ...base, robots: { index: false, follow: true } } : base;
}
