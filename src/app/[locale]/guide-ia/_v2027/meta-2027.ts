/**
 * Métadonnées du Guide IA entreprise v2027 : title, description, canonique, hreflang (fr + en) et image de partage sont
 * ceux de l'ancienne page (FICHE-SEO : « conservés »). Seul `avecApercu` (dans `page.tsx`) y ajoute `noindex` en aperçu.
 */
import type { Metadata } from "next";

import { partageCarte } from "@/lib/images/cartes";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaGuideIa2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/ai-guide" },
    ...partageCarte("guide-ia", SITE_URL),
  });
}
