/**
 * Métadonnées de la Journée IA v2027 : même URL, même canonique, mêmes hreflang (fr + x-default) que l'ancienne page
 * (`buildProductMetadata` avec `alternates: { fr: PATH, en: PATH }`), titre / description / Open Graph de la FICHE-SEO.
 * Image de partage : l'image du site (`/api/og`, celle de l'ancienne page) tant que la session images n'a pas livré
 * `journee-ia-partage.png` (FICHE-SEO N29, « écart I ») : on ne déclare jamais une image qui n'existe pas.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, OG_IMAGE_ALT, TITRE_META } from "./contenu-2027";

export async function metaJourneeIa2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: CHEMIN },
    ogImageAlt: OG_IMAGE_ALT,
  });
}
