/**
 * Métadonnées de « Confirmation » v2027 : `noindex, follow` (fiche SEO, norme N28 ; l'ancienne page portait `noindex, nofollow`) (page de remerciement, jamais indexée, hors sitemap).
 * Le titre est celui de la fiche ; `?type=` n'y entre pas (liste fermée côté corps).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, typeSur, VARIANTES } from "./contenu-2027";

export async function metaConfirmation2027(type?: string | undefined): Promise<Metadata> {
  const v = VARIANTES[typeSur(type)];
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: `${v.titreMeta} · Axion-IA.com`,
    description: DESCRIPTION_META,
  });
  return { ...meta, robots: { index: false, follow: true } };
}
