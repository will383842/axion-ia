import type { Metadata } from "next";
import { blogPagePath } from "@/components/blog/BlogPagination";
import { buildProductMetadata } from "@/lib/seo";

/** Titre de la page N : il porte le numéro, une seule marque en fin (ajoutée par le gabarit). */
export const titrePageBlog2027 = (page: number): string =>
  `Blog IA en entreprise : articles, page ${page}`;

/** Description de la page N : elle porte le numéro, pour ne jamais doubler celle du hub. */
export const descriptionPageBlog2027 = (page: number): string =>
  `Page ${page} du blog d’Axion-IA.com : guides, analyses et définitions pour augmenter vos marges et alléger vos charges, avec l’IA comme moyen.`;

/** Page N (N ≥ 2) du blog : canonique vers elle-même, hreflang et flux RSS comme le hub. */
export async function metaPageBlog2027(page: number): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: blogPagePath(page),
    title: titrePageBlog2027(page),
    description: descriptionPageBlog2027(page),
  });
  return {
    ...meta,
    alternates: { ...meta.alternates, types: { "application/rss+xml": "/fr/blog/feed.xml" } },
  };
}
