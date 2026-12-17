/**
 * Métadonnées de À propos v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page, titre et description
 * de la FICHE-SEO. Titre ABSOLU : « Axion-IA.com » est déjà dans le titre, le gabarit racine ne l'ajoute pas une seconde fois.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, OG_IMAGE_ALT, TITRE_META } from "./contenu-2027";

export async function metaAPropos2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/about" },
    ogImageAlt: OG_IMAGE_ALT,
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
