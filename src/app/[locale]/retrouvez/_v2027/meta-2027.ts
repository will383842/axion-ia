/** Métadonnées de « Retrouvez Axion-IA.com » v2027 : titre absolu (la marque est déjà dans le titre), FR seulement. */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaRetrouvez2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: CHEMIN },
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
