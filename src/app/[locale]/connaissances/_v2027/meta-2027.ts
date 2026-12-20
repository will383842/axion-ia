import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { kbPagePath } from "../_views/fil-kb";
import { DESCRIPTION_CONNAISSANCES_2027, TITRE_CONNAISSANCES_2027 } from "./contenu-2027";

/** Métadonnées de la liste (page 1 et suivantes) : canonique par page et hreflang comme l'ancienne ; title et description de la fiche SEO. */
export async function metaConnaissances2027(page: number): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: kbPagePath(page),
    title:
      page > 1
        ? "Base de connaissances IA — page " + page + " · Axion-IA.com"
        : TITRE_CONNAISSANCES_2027,
    description: DESCRIPTION_CONNAISSANCES_2027,
    alternates: { fr: kbPagePath(page), en: kbPagePath(page) },
  });
}
