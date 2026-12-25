import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_GUIDES_2027, TITRE_GUIDES_2027 } from "./contenu-2027";

/**
 * Métadonnées de la liste des guides v2027 : canonique et hreflang de l'ancienne page ; title et description de la
 * fiche SEO. L'indexation (aucun guide publié = « noindex, follow ») reste décidée par `page.tsx`, comme avant.
 */
export async function metaGuides2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/guides",
    title: TITRE_GUIDES_2027,
    description: DESCRIPTION_GUIDES_2027,
  });
}
