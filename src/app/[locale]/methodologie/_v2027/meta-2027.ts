/**
 * Métadonnées de la Méthodologie v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page ; titre, description
 * et H1 de la FICHE-SEO. Titre ABSOLU (la marque est déjà dans le titre). `og:type` « article » comme l'ancienne page
 * (la page porte un `datePublished` / `dateModified`).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DATE_MAJ_ISO, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaMethodologie2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/methodology" },
    ogType: "article",
    article: {
      publishedTime: "2025-12-01",
      modifiedTime: DATE_MAJ_ISO,
      section: "Méthodologie",
      tags: ["méthodologie IA", "audit IA", "mise en place IA", "gains IA"],
    },
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
