/**
 * Titre et adresse des articles d'une liste de modifications : UNE lecture pour toute la liste.
 * `null` = lecture impossible ; un article absent de la table rendue n'existe plus (ou pas en français).
 */
import { TYPE_CIBLE_ARTICLE } from "../actions/journal";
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
  readonly article: {
    readonly isNews: boolean;
    readonly templateVariant: string | null;
    readonly status: string;
  };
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
        article: { select: { isNews: true, templateVariant: true, status: true } },
      },
    })) as Ligne[];
    return new Map(
      lignes.map((l) => [
        l.articleId,
        {
          // Dépublié : son adresse ne répond plus, le titre seul ferait croire le contraire.
          titre: l.article.status === "published" ? l.title : `${l.title} (hors ligne)`,
          adresse: `/fr/${resolveArticleRoute({ ...l.article, slug: l.slug })}/${l.slug}`,
        },
      ]),
    );
  } catch {
    return null;
  }
}

export interface CibleModifiee {
  readonly cibleType?: string | undefined;
  readonly cibleId: string;
  readonly url?: string | null | undefined;
}

export interface PageModifiee {
  /** Titre de l'article, ou pourquoi il manque ; `null` pour ce qui n'est pas un article. */
  readonly titre: string | null;
  readonly page: string;
}

/** Titre et adresse à montrer pour chaque ligne du journal : jamais l'identifiant d'un article. */
export async function lirePagesModifiees(
  prisma: LecteurArticles,
  lignes: ReadonlyArray<CibleModifiee>,
): Promise<(m: CibleModifiee) => PageModifiee> {
  const articles = await lireArticlesModifies(
    prisma,
    lignes.filter((m) => m.cibleType === TYPE_CIBLE_ARTICLE).map((m) => m.cibleId),
  );
  return (m) => {
    if (m.cibleType !== TYPE_CIBLE_ARTICLE) {
      const page = m.url ?? (m.cibleType === "pr" ? `PR #${m.cibleId.split(":")[0]}` : m.cibleId);
      return { titre: null, page };
    }
    if (articles === null) {
      return { titre: "Titre indisponible pour l'instant", page: m.url ?? "adresse indisponible" };
    }
    const a = articles.get(m.cibleId);
    return a
      ? { titre: a.titre, page: a.adresse }
      : { titre: "Article introuvable", page: m.url ?? "supprimé, ou sans version française" };
  };
}
