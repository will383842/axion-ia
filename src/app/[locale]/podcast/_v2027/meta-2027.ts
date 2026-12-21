/** Métadonnées de « Podcast dirigeants » v2027 : title et description de la FICHE-SEO ; `index, follow` comme l'ancienne page. */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaPodcast2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: CHEMIN },
  });
}
