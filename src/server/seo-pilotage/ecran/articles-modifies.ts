/**
 * Titre et adresse des articles d'une liste de modifications : UNE lecture pour toute la liste.
 * `null` = lecture impossible ; un article absent de la table rendue n'existe plus (ou pas en français).
 */
import { resolveArticleRoute } from "../adaptateur/axion-server-content-gen-blog-resolve-article-route";

export interface LecteurArticles {
  readonly articleTranslation: { findMany(a: unknown): Promise<unknown[]> };
}

export interface ArticleModifie {
  readonly titre: string;
  readonly adresse: string;
}

interface Ligne {
  readonly articleId: string;
  readonly title: string;
  readonly slug: string;
  readonly article: { readonly isNews: boolean; readonly templateVariant: string | null };
}

/** Un seul identifiant mal formé ferait refuser toute la lecture par PostgreSQL. */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function lireArticlesModifies(
  prisma: LecteurArticles,
  ids: ReadonlyArray<string>,
): Promise<ReadonlyMap<string, ArticleModifie> | null> {
  const connus = [...new Set(ids)].filter((id) => UUID.test(id));
  if (connus.length === 0) return new Map();
  try {
    const lignes = (await prisma.articleTranslation.findMany({
      where: { locale: "fr", articleId: { in: connus } },
      select: {
        articleId: true,
        title: true,
        slug: true,
        article: { select: { isNews: true, templateVariant: true } },
      },
    })) as Ligne[];
    return new Map(
      lignes.map((l) => [
        l.articleId,
        {
          titre: l.title,
          adresse: `/fr/${resolveArticleRoute({ ...l.article, slug: l.slug })}/${l.slug}`,
        },
      ]),
    );
  } catch {
    return null;
  }
}
