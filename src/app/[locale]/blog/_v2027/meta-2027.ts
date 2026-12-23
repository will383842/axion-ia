import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { HUB_BLOG_2027, rubrique2027 } from "@/content/contenu-2027/blog";

/** Hub : même URL, même canonique, mêmes hreflang que l'ancienne page ; flux RSS déclaré. */
export async function metaHubBlog2027(page = 1, chemin = "/blog"): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: chemin,
    title: page > 1 ? `${HUB_BLOG_2027.titre} · page ${page}` : HUB_BLOG_2027.titre,
    description: HUB_BLOG_2027.description,
  });
  return {
    ...meta,
    alternates: { ...meta.alternates, types: { "application/rss+xml": "/fr/blog/feed.xml" } },
  };
}

/** Rubrique : titre et description de la surcouche ; noindex,follow si la rubrique est vide (comme avant). */
export async function metaRubrique2027(slug: string, vide: boolean): Promise<Metadata> {
  const r = rubrique2027(slug);
  const base = await buildProductMetadata({
    locale: "fr",
    path: `/blog/categorie/${slug}`,
    title: r?.titre ?? "Articles du blog",
    description: r?.description ?? "Les articles du blog Axion-IA.com.",
    rssFeed: "/fr/blog/feed.xml",
  });
  return vide ? { ...base, robots: { index: false, follow: true } } : base;
}

/** Facette : `noindex, follow` sous le seuil d'articles (fiche SEO). */
export async function metaFacette2027(opts: {
  chemin: string;
  titre: string;
  description: string;
  alternates: { fr: string; en?: string };
  indexable: boolean;
}): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: opts.chemin,
    title: opts.titre,
    description: opts.description,
    alternates: opts.alternates,
  });
  return opts.indexable ? base : { ...base, robots: { index: false, follow: true } };
}

/** Vue d'ensemble des rubriques : même adresse que l'ancienne page ; `noindex, follow` si aucun article (comme avant). */
export async function metaCategories2027(vide: boolean): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: "/blog/categorie",
    title: "Rubriques du blog : audit, formations, mise en place",
    description:
      "Toutes les rubriques du blog Axion-IA.com : audit, formations, mise en place, accompagnement et sites web. Choisissez celle qui répond à votre question.",
    rssFeed: "/fr/blog/feed.xml",
  });
  return vide ? { ...base, robots: { index: false, follow: true } } : base;
}
