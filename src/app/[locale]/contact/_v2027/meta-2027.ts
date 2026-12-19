/**
 * Métadonnées de « Nous écrire » v2027 : title et description de la FICHE-SEO ; canonique, hreflang et Open Graph
 * par `buildProductMetadata` (comme l'ancienne page). `avecApercu` (dans `page.tsx`) ajoute `noindex` en aperçu.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaContact2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
}
