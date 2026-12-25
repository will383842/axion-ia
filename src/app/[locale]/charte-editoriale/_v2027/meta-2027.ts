/**
 * Métadonnées de la Charte éditoriale v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page ; titre et
 * description de la FICHE-SEO. Titre ABSOLU (la marque est déjà dans le titre).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaCharte2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/editorial-policy" },
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
