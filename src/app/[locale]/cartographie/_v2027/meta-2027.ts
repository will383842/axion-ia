import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_2027, OG_IMAGE_ALT_2027, PATH_2027, TITRE_2027 } from "./contenu-2027";

/** Métadonnées de la cartographie v2027 : mêmes fabrique, canonique, hreflang et Open Graph que l'ancienne page. */
export async function metaCartographie2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: PATH_2027,
    title: TITRE_2027,
    description: DESCRIPTION_2027,
    alternates: { fr: PATH_2027, en: PATH_2027 },
    ogImageAlt: OG_IMAGE_ALT_2027,
  });
}
