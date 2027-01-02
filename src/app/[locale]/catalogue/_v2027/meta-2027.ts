import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { META } from "./contenu-2027";

/** Métadonnées du catalogue v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`. */
export async function metaCatalogue2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/catalogue",
    title: META.titre,
    description: META.description,
    seulementFr: true,
  });
}
