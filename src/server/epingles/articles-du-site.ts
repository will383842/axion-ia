/**
 * ARTICLES POUR LES ÉPINGLES (S1s) : liste pure des articles du blog publiés,
 * indexables et routables sous /blog, lue par le Studio par
 * GET /api/interne/articles-epingles. Aucune image, aucun auteur, aucun
 * identifiant interne.
 *
 * PUR : ni Prisma, ni Next, ni lecture d'environnement. L'adresse du site est
 * reçue en paramètre ; la liste vient de `listPublishedArticles`, lue par la
 * route.
 */
import type { ArticleSummary } from "@/lib/knowledge/readers";
import {
  isRoutableArticleSlug,
  resolveArticleRoute,
} from "@/server/content-gen/blog/resolve-article-route";

/** Plafond de la réponse : au-delà, le Studio n'a pas besoin de la suite. */
export const ARTICLES_EPINGLES_MAX = 500;

export interface ArticlePourEpingle {
  slug: string;
  titre: string;
  extrait: string;
  theme: { slug: string; nom: string } | null;
  url: string;
  publieLe: string | null;
}

/** Réduit les espaces (suite, bords) sans toucher au contenu. */
function reduireEspaces(texte: string): string {
  return texte.replace(/\s+/g, " ").trim();
}

/**
 * Épingle = article publié, tier-1, dont la route publique est bien
 * /blog/<slug>. L'ordre reçu est conservé, puis la liste est coupée au plafond.
 */
export function articlesPourEpingles(
  liste: readonly ArticleSummary[],
  siteUrl: string,
): ArticlePourEpingle[] {
  const base = siteUrl.replace(/\/+$/, "");
  const retenus = liste.filter((article) => {
    if (article.indexationTier !== "tier_1_indexable") return false;
    if (!isRoutableArticleSlug(article.slug)) return false;
    if (resolveArticleRoute({ isNews: false, slug: article.slug }) !== "blog") return false;
    const titre = reduireEspaces(article.title);
    return titre.length > 0 && titre !== "(sans titre)";
  });

  return retenus.slice(0, ARTICLES_EPINGLES_MAX).map((article) => ({
    slug: article.slug,
    titre: reduireEspaces(article.title),
    extrait: article.excerpt === null ? "" : reduireEspaces(article.excerpt),
    theme: article.category
      ? { slug: article.category.slug, nom: article.category.name }
      : null,
    url: `${base}/fr/blog/${encodeURIComponent(article.slug)}`,
    publieLe: article.publishedAt === null ? null : article.publishedAt.toISOString(),
  }));
}
