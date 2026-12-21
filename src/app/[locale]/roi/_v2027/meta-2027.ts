/**
 * Métadonnées du Simulateur de gains v2027 : title, description, canonique et hreflang sont ceux de l'ancienne page
 * (FICHE-SEO : « conservés »). Seul `avecApercu` (dans `page.tsx`) y ajoute `noindex` en aperçu.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaSimulateur2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
}
