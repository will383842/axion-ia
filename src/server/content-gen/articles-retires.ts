/**
 * Adresses des articles de BLOG RETIRÉS (statut `archived`, déjà publiés), lues par le proxy pour
 * répondre 410. Une ligne par adresse : `blog/<slug>`.
 *
 * Jamais listés : un brouillon, une actualité (archivées automatiquement après un délai), un guide,
 * un slug qui a un article fichier du même nom, ou une adresse redirigée (renommage dans
 * `ArticleSlugHistory`, redirection active dans `seoRedirection`, dont la fusion d'articles).
 */
import { getAllBlogSlugs } from "@/content/transversal";
import { prisma } from "@/lib/prisma";
import {
  isRoutableArticleSlug,
  resolveArticleRoute,
} from "@/server/content-gen/blog/resolve-article-route";

export const MAX_ARTICLES_RETIRES = 2_000;

export async function adressesArticlesRetires(): Promise<string[]> {
  // Une seule photographie de la base : en `RepeatableRead`, un article remis en ligne ou redirigé
  // pendant la lecture ne peut pas se retrouver dans la liste d'un côté et manquer aux exclusions de
  // l'autre. Les exclusions sont lues en premier.
  const [renommes, redirigees, retires] = await prisma.$transaction(
    [
      prisma.articleSlugHistory.findMany({
        where: {
          oldLocale: "fr",
          article: { status: "published", translations: { some: { locale: "fr" } } },
        },
        select: { oldSlug: true },
      }),
      prisma.seoRedirection.findMany({ where: { etat: "active" }, select: { source: true } }),
      prisma.articleTranslation.findMany({
        where: {
          locale: "fr",
          article: { status: "archived", publishedAt: { not: null }, isNews: false },
        },
        select: { slug: true, article: { select: { templateVariant: true } } },
        orderBy: { article: { updatedAt: "desc" } },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  if (retires.length === 0) return [];
  const exclus = new Set([
    ...getAllBlogSlugs().map((s) => `/fr/blog/${s}`),
    ...renommes.map((r) => `/fr/blog/${r.oldSlug}`),
    ...redirigees.map((r) => r.source),
  ]);
  return retires
    .filter(
      ({ slug, article }) =>
        isRoutableArticleSlug(slug) &&
        !/\s/.test(slug) &&
        resolveArticleRoute({ ...article, isNews: false, slug }) === "blog" &&
        !exclus.has(`/fr/blog/${slug}`),
    )
    .slice(0, MAX_ARTICLES_RETIRES)
    .map(({ slug }) => `blog/${slug}`);
}
