/**
 * Métadonnées de « Demande de devis » v2027 : title et description de la FICHE-SEO § 2 ; canonique, hreflang et Open
 * Graph par `buildProductMetadata`. `avecApercu` (dans `page.tsx`) ajoute `noindex` en aperçu. Page indexable.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaDemandeDevis2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
}
