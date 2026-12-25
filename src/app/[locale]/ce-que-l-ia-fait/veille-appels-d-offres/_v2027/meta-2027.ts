/**
 * Métadonnées de la page v2027 : même adresse que la maquette, titre ABSOLU (la marque est déjà dans le titre),
 * français seulement (aucune version anglaise : pas de hreflang `en`). Partage : image de la maquette (1 200 × 630).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, IMAGE_PARTAGE, TITRE_META } from "./contenu-2027";

export async function metaVeilleAppelsOffres2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    ogType: "article",
    ogImage: IMAGE_PARTAGE.url,
    ogImageWidth: IMAGE_PARTAGE.largeur,
    ogImageHeight: IMAGE_PARTAGE.hauteur,
    ogImageAlt: IMAGE_PARTAGE.alt,
    seulementFr: true,
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
