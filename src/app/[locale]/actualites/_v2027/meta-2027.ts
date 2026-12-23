import type { Metadata } from "next";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { DESCRIPTION_ACTUALITES_2027, TITRE_ACTUALITES_2027 } from "./contenu-2027";
import { nombreDeBreves } from "./donnees";

/**
 * Métadonnées de la liste : canonique, hreflang, flux RSS identiques à l'ancienne page ; title et description de la
 * fiche SEO. Même règle anti soft-404 qu'avant : aucune brève publiée = « noindex, follow » (sauf au build sous URLs stub).
 */
export async function metaActualites2027(): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: "/actualites",
    title: TITRE_ACTUALITES_2027,
    description: DESCRIPTION_ACTUALITES_2027,
    alternates: { fr: "/actualites", en: "/actualites" },
    rssFeed: `${SITE_URL}/fr/actualites/feed.xml`,
  });
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return base;
  if ((await nombreDeBreves()) === 0) {
    return { ...base, robots: { index: false, follow: true } };
  }
  return base;
}
