import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_STACK_2027, PATH_STACK_2027, TITRE_STACK_2027 } from "./contenu-2027";

/** Métadonnées de la liste des outils v2027 : canonique et hreflang de l'ancienne page, title et description de la fiche SEO. */
export async function metaStack2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: PATH_STACK_2027,
    title: TITRE_STACK_2027,
    description: DESCRIPTION_STACK_2027,
    alternates: { fr: "/stack-ia", en: "/ai-stack" },
  });
}
