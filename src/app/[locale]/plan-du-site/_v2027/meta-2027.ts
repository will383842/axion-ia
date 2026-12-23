/**
 * Métadonnées du Plan du site v2027 : titre et description de la FICHE-SEO. Titre ABSOLU (la marque est déjà dans le
 * titre). Pas de version anglaise : la locale EN est renvoyée vers le français.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaPlan2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: CHEMIN },
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
