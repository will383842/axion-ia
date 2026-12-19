/**
 * Métadonnées du hub Sites web IA v2027 : même URL, même canonique, mêmes hreflang (fr + x-default) que l'ancienne page,
 * même title ; description réécrite (FICHE-SEO § A : elle porte maintenant le mot-clé principal).
 * Les 13 sous-pages gardent EXACTEMENT les métadonnées de leur ancien `page.tsx` (elles n'importent pas ce fichier).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_HUB, HUB_DESCRIPTION_META, HUB_OG_ALT, HUB_TITRE_META } from "./contenu-2027";

export async function metaHub2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN_HUB,
    title: HUB_TITRE_META,
    description: HUB_DESCRIPTION_META,
    alternates: { fr: CHEMIN_HUB, en: CHEMIN_HUB },
    ogImageAlt: HUB_OG_ALT,
  });
}
