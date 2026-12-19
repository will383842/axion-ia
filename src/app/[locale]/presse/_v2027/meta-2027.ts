/**
 * Métadonnées de la salle de presse et du kit média v2027 : même URL, même canonique, mêmes hreflang que l'ancienne
 * page (`/presse` ↔ `/press`), titre et description de la FICHE-SEO. Titre ABSOLU : la marque est déjà dans le titre.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import {
  CHEMIN,
  CHEMIN_KIT,
  DESCRIPTION_META,
  DESCRIPTION_META_KIT,
  OG_IMAGE_ALT,
  OG_IMAGE_ALT_KIT,
  TITRE_META,
  TITRE_META_KIT,
} from "./contenu-2027";

export async function metaPresse2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/press" },
    ogImageAlt: OG_IMAGE_ALT,
  });
  return { ...meta, title: { absolute: TITRE_META } };
}

/** Le kit média n'a pas d'équivalent anglais (la locale anglaise est renvoyée vers le français) : canonique FR seul. */
export async function metaKitMedia2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_KIT,
    title: TITRE_META_KIT,
    description: DESCRIPTION_META_KIT,
    alternates: { fr: CHEMIN_KIT },
    ogImageAlt: OG_IMAGE_ALT_KIT,
  });
  return { ...meta, title: { absolute: TITRE_META_KIT } };
}
