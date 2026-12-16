/**
 * UNE seule règle d'indexabilité d'un article de blog / guide, partagée par le plan du site et par la page.
 *
 * Règle : « une page indexable est dans son plan, une page hors plan est noindex ».
 *
 * DÉCISION (plan-maître point 6, « barrière non rétroactive ») : la barrière de note ne met JAMAIS en noindex un
 * article déjà publié et indexable. Un article publié AVANT `BARRIERE_NOTE_DEPUIS` reste indexable ET est au plan,
 * quelle que soit sa note (nulle ou < 70 comprises) : la règle « page ↔ plan » tient dans ce sens. Seuls les
 * articles publiés À PARTIR de cette date doivent atteindre `BLOG_SITEMAP_MIN_QUALITY_SCORE` ET rester sous
 * `BARRIERE_RESSEMBLANCE_MAX` (V5-4) ; sinon ils sont `noindex, follow` et hors plan (la note peut les rattraper ;
 * la ressemblance, mesurée une fois à la génération, ne se rattrape que par une réécriture). Sans date de publication : traité comme
 * existant (jamais de sortie d'index par défaut de donnée).
 *
 * Périmètre : articles de base (`Article`), non « actualité ». Les articles du système de fichiers n'ont pas de
 * note : ils sont dans le plan sans condition (inchangé). Le filtre « étude de cas non conforme » reste propre
 * à la page et au plan (`casAMasquer` / `slugsCasNonConformes`).
 */

/** Date de la décision : les articles publiés avant ne sont jamais soumis à la barrière de note. */
export const BARRIERE_NOTE_DEPUIS = new Date("2026-12-09T00:00:00.000Z");

/**
 * V5-4 — date propre du volet RESSEMBLANCE (distincte de `BARRIERE_NOTE_DEPUIS`, déjà en ligne avec #3293) :
 * un article publié AVANT n'est jamais mis en noindex pour ressemblance, même s'il est publié après la date
 * de la note. Postérieure à la mise en ligne de V5-4 (créneau qui suit la fusion).
 *
 * ⚠️ Repoussée du 11/12 au 23/12/2026 00:00 UTC (reprise du 16/12) : le 11/12 était déjà dépassé, donc tout
 * article publié depuis serait passé en noindex au déploiement si sa ressemblance dépasse 0,30 (règle
 * « jamais de noindex sur un article déjà publié »). Si la fusion et la mise en ligne glissent au-delà
 * du 23/12, REPOUSSER cette date dans la même PR AVANT de fusionner (lendemain du créneau de mise en ligne).
 */
export const BARRIERE_RESSEMBLANCE_DEPUIS = new Date("2026-12-23T00:00:00.000Z");

/** Plancher de qualité du plan blog (lot 9, audit 24/10/2026). */
export const BLOG_SITEMAP_MIN_QUALITY_SCORE = 70;

/**
 * V5-4 — ressemblance maximale (Jaccard interne mesuré à la génération, `Article.plagiarismScore`, de 0 à 1) :
 * un NOUVEAU article au-delà de 0,30 (strict, cf. arrondi Decimal(5,2)) d'un contenu existant est `noindex,follow`. Même seuil que la porte de
 * génération (`PLAGIARISM_THRESHOLD_DEFAULT`), FIXE ici : si Will règle `policies.plagiarismJaccardInternal` plus haut en
 * base, ce seuil est à aligner à la main. Non mesurée (null / illisible) = jamais de noindex inventé.
 */
export const BARRIERE_RESSEMBLANCE_MAX = 0.3;

export type IndexationTierDb =
  "tier_1_indexable" | "tier_2_noindex_follow" | "tier_3_noindex_nofollow";

export interface ArticleIndexabilite {
  readonly indexationTier: IndexationTierDb | null | undefined;
  readonly isNews?: boolean | null | undefined;
  readonly qualityScore: number | null | undefined;
  /** Ressemblance interne (0-1) ; nombre ou Decimal Prisma. Absente / null / illisible = non mesurée. */
  readonly plagiarismScore?: number | { toString(): string } | null | undefined;
  /** Date de publication ; absente = article existant (barrière non appliquée). */
  readonly publishedAt?: Date | string | null | undefined;
}

/** Fragment `where` Prisma du plan blog : la MÊME règle que `articleDansLePlanBlog`. */
export const WHERE_ARTICLE_DANS_LE_PLAN_BLOG = {
  indexationTier: "tier_1_indexable" as const,
  isNews: false as const,
  AND: [
    {
      OR: [
        { publishedAt: null },
        { publishedAt: { lt: BARRIERE_NOTE_DEPUIS } },
        { qualityScore: { gte: BLOG_SITEMAP_MIN_QUALITY_SCORE } },
      ],
    },
    {
      OR: [
        { publishedAt: null },
        { publishedAt: { lt: BARRIERE_RESSEMBLANCE_DEPUIS } },
        { plagiarismScore: null },
        { plagiarismScore: { lte: BARRIERE_RESSEMBLANCE_MAX } },
      ],
    },
  ],
};

/** Vrai si la barrière de note s'applique à cet article (publié à partir de la date de décision). */
export function barriereApplicable(publishedAt: Date | string | null | undefined): boolean {
  return publieDepuis(publishedAt, BARRIERE_NOTE_DEPUIS);
}

/** Vrai si la barrière de ressemblance s'applique (publié à partir de `BARRIERE_RESSEMBLANCE_DEPUIS`). */
export function barriereRessemblanceApplicable(
  publishedAt: Date | string | null | undefined,
): boolean {
  return publieDepuis(publishedAt, BARRIERE_RESSEMBLANCE_DEPUIS);
}

function publieDepuis(publishedAt: Date | string | null | undefined, depuis: Date): boolean {
  if (publishedAt === null || publishedAt === undefined) return false;
  const t = new Date(publishedAt).getTime();
  return Number.isFinite(t) && t >= depuis.getTime();
}

/** Ressemblance trop forte ? Non mesurée ou illisible = faux. */
export function ressemblanceTropForte(score: ArticleIndexabilite["plagiarismScore"]): boolean {
  if (score === null || score === undefined) return false;
  const n = typeof score === "number" ? score : Number(score.toString());
  // Strictement supérieur : `Article.plagiarismScore` est en Decimal(5,2), un 0,296 de la porte de génération
  // (< 0,30) est stocké 0,30 et ne doit pas basculer en noindex.
  return Number.isFinite(n) && n > BARRIERE_RESSEMBLANCE_MAX;
}

/** Un article de base est-il dans `sitemap-blog.xml` (hors filtre « étude de cas ») ? */
export function articleDansLePlanBlog(a: ArticleIndexabilite): boolean {
  if (a.indexationTier !== "tier_1_indexable" || a.isNews === true) return false;
  if (barriereRessemblanceApplicable(a.publishedAt) && ressemblanceTropForte(a.plagiarismScore)) {
    return false;
  }
  if (!barriereApplicable(a.publishedAt)) return true;
  return typeof a.qualityScore === "number" && a.qualityScore >= BLOG_SITEMAP_MIN_QUALITY_SCORE;
}

/**
 * Tier effectif servi par la page : un tier 1 NOUVEAU (publié depuis la barrière) hors plan devient tier 2
 * (`noindex, follow`). Un article existant n'est jamais dégradé. Les autres tiers et les actualités sont inchangés.
 */
export function tierEffectifArticle(a: ArticleIndexabilite): IndexationTierDb {
  const tier = a.indexationTier ?? "tier_2_noindex_follow";
  if (tier === "tier_1_indexable" && a.isNews !== true && !articleDansLePlanBlog(a)) {
    return "tier_2_noindex_follow";
  }
  return tier;
}
