/**
 * Adresses des articles et actualités RETIRÉS (statut `archived`, déjà publiés), lues par le proxy
 * pour répondre 410. Une ligne par adresse : `blog/<slug>` ou `actualites/<slug>`.
 *
 * Mêmes exclusions que les pages : un slug qui a une redirection vers un article publié la garde ;
 * sous `/blog`, un article fichier du même slug reste servi. Un brouillon n'est jamais listé.
 */
import { getAllBlogSlugs } from "@/content/transversal";
import { prisma } from "@/lib/prisma";

export async function adressesArticlesRetires(): Promise<string[]> {
  const retires = await prisma.articleTranslation.findMany({
    where: { locale: "fr", article: { status: "archived", publishedAt: { not: null } } },
    select: { slug: true },
  });
  if (retires.length === 0) return [];
  const rediriges = await prisma.articleSlugHistory.findMany({
    where: {
      oldLocale: "fr",
      article: { status: "published", translations: { some: { locale: "fr" } } },
    },
    select: { oldSlug: true },
  });
  const avecRedirection = new Set(rediriges.map((r) => r.oldSlug));
  const fichiers = new Set(getAllBlogSlugs());
  return retires
    .filter(({ slug }) => !avecRedirection.has(slug))
    .flatMap(({ slug }) =>
      fichiers.has(slug) ? [`actualites/${slug}`] : [`blog/${slug}`, `actualites/${slug}`],
    );
}
