import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DESCRIPTION_RESSOURCES_2027, TITRE_RESSOURCES_2027 } from "./contenu-2027";

/** Métadonnées du hub : title, description, canonique, flux RSS et JSON Feed identiques à l'ancienne page. */
export async function metaRessources2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: "/ressources",
    title: TITRE_RESSOURCES_2027,
    description: DESCRIPTION_RESSOURCES_2027,
  });
  return {
    ...meta,
    alternates: {
      ...meta.alternates,
      types: {
        "application/rss+xml": "/fr/ressources/feed.xml",
        "application/feed+json": "/fr/ressources/feed.json",
      },
    },
  };
}
