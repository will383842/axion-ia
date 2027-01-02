import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import {
  LARGEUR_JPEG_DESSIN,
  DESSINS_CATALOGUE,
  hauteurJpegDessin,
  srcJpegDessin,
} from "@/content/catalogue-dessins";
import { SITE_URL } from "@/lib/seo";
import { META } from "./contenu-2027";

/** Métadonnées du catalogue v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`. */
export async function metaCatalogue2027(): Promise<Metadata> {
  const couverture = DESSINS_CATALOGUE.couverture;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: "/catalogue",
    title: META.titre,
    description: META.description,
    seulementFr: true,
    ogImage: `${SITE_URL}${srcJpegDessin(couverture)}`,
    ogImageWidth: LARGEUR_JPEG_DESSIN,
    ogImageHeight: hauteurJpegDessin(couverture),
    ogImageAlt: couverture.alt,
  });
  // Titre absolu : le suffixe de marque est déjà dedans (60 caractères au plus).
  return { ...meta, title: { absolute: META.titre } };
}
