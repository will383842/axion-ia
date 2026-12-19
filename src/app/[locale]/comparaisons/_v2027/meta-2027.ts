import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_HUB_2027, TITRE_HUB_2027 } from "./contenu-2027";

/** Métadonnées du hub : title et description de la fiche SEO ; canonique et hreflang inchangés (fr, en). */
export async function metaComparatifs2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/comparaisons",
    title: TITRE_HUB_2027,
    description: DESCRIPTION_HUB_2027,
    alternates: { fr: "/comparaisons", en: "/comparisons" },
  });
}
