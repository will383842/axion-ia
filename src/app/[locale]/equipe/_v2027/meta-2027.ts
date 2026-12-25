/**
 * Métadonnées du hub équipe v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page ; titre et description
 * de `content/equipe/hub.ts` (aucune perte SEO, une seule source).
 */
import type { Metadata } from "next";

import { HUB_META_DESCRIPTION, HUB_META_TITRE } from "@/content/equipe/hub";
import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN } from "./contenu-2027";

export async function metaEquipe2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: HUB_META_TITRE,
    description: HUB_META_DESCRIPTION,
    alternates: { fr: CHEMIN },
  });
}
