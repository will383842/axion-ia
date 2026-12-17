/**
 * Métadonnées du Coaching IA v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page
 * (`buildProductMetadata`, `alternates: { fr: "/un-a-un", en: "/one-to-one" }`), titre / description / Open Graph
 * de la FICHE-SEO. Image de partage : l'image du site (`/api/og`, celle de l'ancienne page) tant que
 * `coaching-ia-1200x630.jpg` n'existe pas : on ne déclare jamais une image absente.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, OG_IMAGE_ALT, TITRE_META } from "./contenu-2027";

export async function metaCoaching2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/one-to-one" },
    ogImageAlt: OG_IMAGE_ALT,
  });
}
