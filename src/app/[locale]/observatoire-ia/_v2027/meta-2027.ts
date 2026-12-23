import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_OBSERVATOIRE_2027, TITRE_OBSERVATOIRE_2027 } from "./contenu-2027";

/** Métadonnées de l'Observatoire : title et description de la fiche SEO ; canonique et hreflang inchangés. */
export async function metaObservatoire2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/observatoire-ia",
    title: TITRE_OBSERVATOIRE_2027,
    description: DESCRIPTION_OBSERVATOIRE_2027,
    alternates: { fr: "/observatoire-ia", en: "/observatoire-ia" },
  });
}
