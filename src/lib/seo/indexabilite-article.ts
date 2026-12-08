/**
 * UNE seule règle d'indexabilité d'un article de blog / guide, partagée par le plan du site et par la page.
 *
 * Règle : « une page indexable est dans son plan, une page hors plan est noindex ».
 *
 * Avant (mesuré le 07/12/2026) : le plan `sitemap-blog.xml` exigeait `qualityScore >= 70`, la page non :
 * 17 articles servaient `index, follow` sans figurer au plan (candidats typiques à « Explorée, non indexée »).
 * Désormais les deux lisent CE module : `articleDansLePlanBlog` décide de l'entrée au plan, `tierEffectif`
 * décide du robots de la page. Un article tier 1 sous le seuil (ou jamais noté) est `noindex, follow`
 * tant qu'il n'atteint pas le seuil : il redevient indexable et entre au plan DANS LA MÊME ÉVOLUTION de sa note.
 *
 * Périmètre : articles de base (`Article`), non « actualité ». Les articles du système de fichiers n'ont pas de
 * note : ils sont dans le plan sans condition (inchangé). Le filtre « étude de cas non conforme » reste propre
 * à la page et au plan (`casAMasquer` / `slugsCasNonConformes`).
 */

/** Plancher de qualité du plan blog (lot 9, audit 24/10/2026). */
export const BLOG_SITEMAP_MIN_QUALITY_SCORE = 70;

export type IndexationTierDb =
  "tier_1_indexable" | "tier_2_noindex_follow" | "tier_3_noindex_nofollow";

export interface ArticleIndexabilite {
  readonly indexationTier: IndexationTierDb | null | undefined;
  readonly isNews?: boolean | null | undefined;
  readonly qualityScore: number | null | undefined;
}

/** Fragment `where` Prisma du plan blog : la MÊME règle que `articleDansLePlanBlog`. */
export const WHERE_ARTICLE_DANS_LE_PLAN_BLOG = {
  indexationTier: "tier_1_indexable",
  isNews: false,
  qualityScore: { gte: BLOG_SITEMAP_MIN_QUALITY_SCORE },
} as const;

/** Un article de base est-il dans `sitemap-blog.xml` (hors filtre « étude de cas ») ? */
export function articleDansLePlanBlog(a: ArticleIndexabilite): boolean {
  return (
    a.indexationTier === "tier_1_indexable" &&
    a.isNews !== true &&
    typeof a.qualityScore === "number" &&
    a.qualityScore >= BLOG_SITEMAP_MIN_QUALITY_SCORE
  );
}

/**
 * Tier effectif servi par la page : un tier 1 hors plan (note insuffisante ou absente) devient tier 2
 * (`noindex, follow`). Les autres tiers et les actualités sont inchangés.
 */
export function tierEffectifArticle(a: ArticleIndexabilite): IndexationTierDb {
  const tier = a.indexationTier ?? "tier_2_noindex_follow";
  if (tier === "tier_1_indexable" && a.isNews !== true && !articleDansLePlanBlog(a)) {
    return "tier_2_noindex_follow";
  }
  return tier;
}
