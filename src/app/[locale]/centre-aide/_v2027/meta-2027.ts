/**
 * Métadonnées du centre d'aide v2027 : mêmes URL, mêmes canoniques, mêmes hreflang, mêmes titres que l'ancien code
 * (`buildProductMetadata`) ; la description d'un article suit l'extrait corrigé (surcouche), bornée en longueur.
 */
import type { Metadata } from "next";

import { buildProductMetadata, truncateMetaDescription } from "@/lib/seo";

import { HUB_AIDE } from "./contenu-2027";
import type { ArticleAide } from "./donnees";

export async function metaHubAide(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/centre-aide",
    title: HUB_AIDE.titreMeta,
    description: HUB_AIDE.descriptionMeta,
    alternates: { fr: "/centre-aide", en: "/help" },
  });
}

export async function metaCategorieAide(slug: string, nom: string): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: `/centre-aide/categorie/${slug}`,
    title: `${nom} · Aide Axion-IA.com`,
    description: `Articles d'aide Axion-IA.com dans la catégorie ${nom}.`,
    alternates: { fr: `/centre-aide/categorie/${slug}`, en: `/help/category/${slug}` },
  });
}

export async function metaArticleAide(a: ArticleAide): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: `/centre-aide/${a.slug}`,
    title: `${a.titre} · Aide Axion-IA.com`,
    description: truncateMetaDescription(a.extrait),
    alternates: { fr: `/centre-aide/${a.slug}`, en: `/help/${a.slug}` },
    ogType: "article",
  });
}
