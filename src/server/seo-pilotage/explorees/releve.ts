/**
 * O8-1 : relevé des articles de blog que Google a explorés sans les indexer, et proposition pour
 * chacun. LECTURE SEULE : rien n'est modifié, redirigé ni dépublié.
 *
 * Article concerné : publié depuis 28 jours, français, servi sous `/fr/blog/`, au plan du site ; état
 * Google « explorée, non indexée » sans interruption depuis 28 jours (`GscInspection`, une ligne par
 * changement) ; pas un article « ville » ; aucune modification SEO proposée, ou appliquée depuis
 * moins de 28 jours. Sans catégorie : compté à part.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_EXPLOREES_ENABLED="true"` exact, aucune lecture.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  isRoutableArticleSlug,
  resolveArticleRoute,
} from "../adaptateur/axion-server-content-gen-blog-resolve-article-route";
import { articleDansLePlanBlog } from "../adaptateur/axion-lib-seo-indexabilite-article";
import { JOURS_VERROU, MS_JOUR, TYPE_CIBLE_ARTICLE } from "../actions/journal";
import { villeDuSlug, type Communes } from "../articles-ville/releve";
import { etatDePage } from "../inspection/echantillon-familles";
import { lireClicsGoogleParChemin } from "../lecture-unique/clics-google";
import {
  proposer,
  resumerThemes,
  type ArticleACalculer,
  type ArticleExplore,
  type ThemeExplore,
} from "./proposer";

export type { ActionExploree, ArticleExplore, ThemeExplore } from "./proposer";

export const JOURS_NON_INDEXE = 28;
export const JOURS_DEPUIS_PUBLICATION = 28;
export const JOURS_CLICS = 90;

export interface ReleveExplorees {
  /** Le thème conseillé en premier. */
  readonly themes: readonly ThemeExplore[];
  readonly articles: readonly ArticleExplore[];
  readonly sansTheme: number;
  /** `AAAA-MM-JJ` de la plus ancienne inspection conservée ; `null` : aucune. */
  readonly inspectionsDepuis: string | null;
}

export function exploreesActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_EXPLOREES_ENABLED"] === "true";
}

type Lecteur = Pick<
  PrismaClient,
  "articleTranslation" | "gscInspection" | "seoModification" | "gscPageJour"
>;

interface LigneEtat {
  readonly inspecteLe: Date;
  readonly verdict: string | null;
  readonly couverture: string | null;
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);

/** Dernier état connu, et début de la période « explorée, non indexée » ininterrompue. */
function situation(lignes: ReadonlyArray<LigneEtat>): {
  indexee: boolean;
  nonIndexeeDepuis: Date | null;
} {
  const recentes = [...lignes].sort((a, b) => b.inspecteLe.getTime() - a.inspecteLe.getTime());
  let depuis: Date | null = null;
  for (const l of recentes) {
    if (etatDePage(l.verdict, l.couverture) !== "exploree_non_indexee") break;
    depuis = l.inspecteLe;
  }
  const derniere = recentes[0];
  return {
    indexee: !!derniere && etatDePage(derniere.verdict, derniere.couverture) === "indexee",
    nonIndexeeDepuis: depuis,
  };
}

async function lire(
  prisma: Lecteur,
  communes: Communes,
  maintenant: Date,
): Promise<ReleveExplorees> {
  const ilYa = (n: number) => new Date(maintenant.getTime() - n * MS_JOUR);

  // D'abord les adresses et les états ; les corps ne sont lus que pour les articles utiles.
  const adresses = await prisma.articleTranslation.findMany({
    where: { locale: "fr", article: { status: "published", isNews: false } },
    select: {
      articleId: true,
      slug: true,
      title: true,
      article: {
        select: {
          categoryId: true,
          category: { select: { nameFr: true } },
          publishedAt: true,
          indexationTier: true,
          isNews: true,
          templateVariant: true,
          qualityScore: true,
          seoScore: true,
          plagiarismScore: true,
          _count: { select: { slugHistory: true } },
        },
      },
    },
    orderBy: { slug: "asc" },
  });
  const blog = adresses.flatMap((t) => {
    const a = t.article;
    const route = resolveArticleRoute({
      isNews: a.isNews,
      templateVariant: a.templateVariant,
      slug: t.slug,
    });
    if (a.isNews || route !== "blog" || !isRoutableArticleSlug(t.slug)) return [];
    if (!articleDansLePlanBlog(a) || villeDuSlug(t.slug, communes)) return [];
    return [{ ...t, chemin: `/fr/blog/${t.slug}` }];
  });

  const [lignesEtat, premiere] = await Promise.all([
    prisma.gscInspection.findMany({
      where: { chemin: { in: blog.map((b) => b.chemin) } },
      select: { chemin: true, inspecteLe: true, verdict: true, couverture: true },
    }),
    prisma.gscInspection.findFirst({
      orderBy: { inspecteLe: "asc" },
      select: { inspecteLe: true },
    }),
  ]);
  const etats = new Map<string, LigneEtat[]>();
  for (const l of lignesEtat) {
    const liste = etats.get(l.chemin);
    if (liste) liste.push(l);
    else etats.set(l.chemin, [l]);
  }

  const pivots: typeof blog = [];
  const candidats: Array<(typeof blog)[number] & { depuis: string }> = [];
  for (const b of blog) {
    const { indexee, nonIndexeeDepuis } = situation(etats.get(b.chemin) ?? []);
    if (indexee) pivots.push(b);
    const publie = b.article.publishedAt;
    if (
      nonIndexeeDepuis &&
      nonIndexeeDepuis <= ilYa(JOURS_NON_INDEXE) &&
      publie &&
      publie <= ilYa(JOURS_DEPUIS_PUBLICATION)
    ) {
      candidats.push({ ...b, depuis: jour(nonIndexeeDepuis) });
    }
  }

  const modifications = candidats.length
    ? await prisma.seoModification.findMany({
        where: {
          cibleType: TYPE_CIBLE_ARTICLE,
          cibleId: { in: candidats.map((c) => c.articleId) },
          etat: { in: ["proposee", "appliquee", "mesuree"] },
        },
        select: { cibleId: true, etat: true, appliqueeLe: true },
      })
    : [];
  const bloques = new Set(
    modifications
      .filter(
        (m) => m.etat === "proposee" || (!!m.appliqueeLe && m.appliqueeLe > ilYa(JOURS_VERROU)),
      )
      .map((m) => m.cibleId),
  );
  const concernes = candidats.filter((c) => !bloques.has(c.articleId));

  // Tous types de recherche : une page qui reçoit encore le moindre clic est laissée.
  const clics = new Map(
    (concernes.length
      ? await lireClicsGoogleParChemin(prisma, {
          debut: ilYa(JOURS_CLICS),
          typeRecherche: null,
          chemins: concernes.map((c) => c.chemin),
        })
      : []
    ).map((l) => [l.chemin, l.clics]),
  );

  const utiles = concernes.length ? [...concernes, ...pivots].map((a) => a.articleId) : [];
  const corps = new Map(
    (utiles.length
      ? await prisma.articleTranslation.findMany({
          where: { locale: "fr", articleId: { in: utiles } },
          select: { articleId: true, body: true },
        })
      : []
    ).map((l) => [l.articleId, l.body]),
  );

  const aCalculer = (b: (typeof blog)[number]): ArticleACalculer => ({
    articleId: b.articleId,
    chemin: b.chemin,
    titre: b.title,
    themeId: b.article.categoryId,
    themeNom: b.article.category?.nameFr ?? null,
    corps: corps.get(b.articleId) ?? "",
    clics: clics.get(b.chemin) ?? 0,
    renomme: b.article._count.slugHistory > 0,
    qualityScore: b.article.qualityScore,
    seoScore: b.article.seoScore,
  });
  const articles = proposer(
    concernes.map((c) => ({ ...aCalculer(c), depuis: c.depuis })),
    concernes.length ? pivots.map(aCalculer) : [],
  );
  const noms = new Map(
    concernes.flatMap((c) =>
      c.article.categoryId && c.article.category
        ? [[c.article.categoryId, c.article.category.nameFr] as const]
        : [],
    ),
  );
  return {
    themes: resumerThemes(articles, noms),
    articles,
    sansTheme: concernes.filter((c) => !c.article.categoryId).length,
    inspectionsDepuis: premiere ? jour(premiere.inspecteLe) : null,
  };
}

/** `undefined` : éteint, aucune lecture. `null` : lecture impossible. */
export async function chargerExplorees(
  prisma: Lecteur,
  env: Readonly<Record<string, string | undefined>>,
  communes: Communes,
  maintenant: Date,
): Promise<ReleveExplorees | null | undefined> {
  if (!exploreesActif(env)) return undefined;
  try {
    return await lire(prisma, communes, maintenant);
  } catch {
    return null;
  }
}
