import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_HUB_2027, TITRE_HUB_2027 } from "./jsonld-2027";

/** Métadonnées du hub : title, description, canonique et hreflang identiques à l'ancienne page. */
export async function metaGlossaire2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/glossaire",
    title: TITRE_HUB_2027,
    description: DESCRIPTION_HUB_2027,
    alternates: { fr: "/glossaire", en: "/glossary" },
  });
}
