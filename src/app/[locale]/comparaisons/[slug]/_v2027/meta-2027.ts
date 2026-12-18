import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { getComparison } from "@/content/comparaisons";

/** Métadonnées d'une fiche : `titreMeta` et `descriptionMeta` EXISTANTS (aucun changement de référencement). */
export async function metaFiche2027(slug: string): Promise<Metadata> {
  const c = getComparison(slug);
  if (!c) return {};
  return buildProductMetadata({
    locale: "fr",
    path: `/comparaisons/${slug}`,
    title: c.titreMeta ?? `${c.fr.title} · Axion-IA.com`,
    description: c.descriptionMeta ?? c.fr.excerpt,
  });
}
