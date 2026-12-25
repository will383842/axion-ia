/**
 * Métadonnées des pages « L'IA pour <public> » v2027 : titre, description et canonique propres à chaque page (texte
 * des maquettes), français seulement, image de partage 1200 × 630 propre à la page (`/og/pour/<slug>.jpg`).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_POUR, pageParSlug } from "./contenu-2027";

export async function metaPour(slug: string): Promise<Metadata> {
  const p = pageParSlug(slug);
  if (!p) return {};
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: `${CHEMIN_POUR}/${p.slug}`,
      title: p.titreMeta,
      description: p.descriptionMeta,
      ogImage: `/og/pour/${p.slug}.jpg`,
      ogImageWidth: 1200,
      ogImageHeight: 630,
      ogImageAlt: p.ogAlt,
      seulementFr: true,
    })),
    title: { absolute: p.titreMeta },
  };
}
