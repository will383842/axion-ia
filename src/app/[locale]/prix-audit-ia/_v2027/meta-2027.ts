/** Métadonnées de « Combien coûte un audit IA ? » v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page. */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, OG_IMAGE_ALT, TITRE_META } from "./contenu-2027";

export async function metaPrixAuditIa2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: CHEMIN },
    ogImageAlt: OG_IMAGE_ALT,
  });
}
