/**
 * P-dc-5 : relevé des articles « mot-clé + ville », pour la décision de Will (enrichir, fusionner ou
 * laisser). LECTURE SEULE : rien n'est modifié, redirigé ni dépublié.
 *
 * - Repérage : l'adresse française de l'article FINIT par le nom d'une commune, entier ou sans ses
 *   mots vides (forme produite par la chaîne). Une commune qui porte
 *   un nom courant peut donc être repérée à tort : la liste est affichée pour être vérifiée.
 * - Similitude : part des suites de 6 mots d'un article retrouvées dans l'article « ville » le plus
 *   proche. Texte trop court : « non mesurée », jamais 0 %.
 * - ÉTEINT PAR DÉFAUT : sans `SEO_ARTICLES_VILLE_ENABLED="true"` exact, aucune lecture.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { slugSeo } from "../adaptateur/axion-server-content-gen-chaine-branchement-slug-seo";
import { shingles } from "../adaptateur/axion-server-content-gen-quality-plagiarism";

export const MOTS_PAR_SUITE = 6;
export const SEUIL_FORTE = 0.3;
export const SEUIL_MOYENNE = 0.15;
/** Borne de lecture : au-delà, le relevé dit qu'il est tronqué. */
export const ARTICLES_MAX = 1_000;

export interface Commune {
  readonly nom: string;
  readonly region: string;
}
export type Communes = ReadonlyMap<string, Commune>;

export type Etat = "publie_indexable" | "publie_noindex" | "brouillon" | "archive";

export interface ArticleLu {
  readonly slug: string;
  readonly corps: string;
  readonly statut: string;
  readonly palier: string;
}

export interface LigneArticleVille {
  readonly slug: string;
  readonly ville: string;
  readonly region: string;
  readonly etat: Etat;
  readonly partCommune: number | null;
  readonly proche: string | null;
}

export interface ReleveArticlesVille {
  readonly total: number;
  readonly tronque: boolean;
  readonly parEtat: Record<Etat, number>;
  readonly parRegion: ReadonlyArray<{ readonly region: string; readonly articles: number }>;
  readonly similitude: {
    readonly forte: number;
    readonly moyenne: number;
    readonly faible: number;
    readonly nonMesuree: number;
  };
  readonly articles: ReadonlyArray<LigneArticleVille>;
}

/**
 * La chaîne retire les mots vides des adresses (`slugSeo`) : « aix-en-provence » y devient
 * « aix-provence » et « le-mans », « mans ». Forme courte vers commune, calculée une fois.
 */
const formesCourtes = new WeakMap<Communes, ReadonlyMap<string, string>>();

function formesCourtesDe(communes: Communes): ReadonlyMap<string, string> {
  let formes = formesCourtes.get(communes);
  if (!formes) {
    formes = new Map([...communes.keys()].map((slug) => [slugSeo(slug), slug]));
    formesCourtes.set(communes, formes);
  }
  return formes;
}

export function villeDuSlug(slug: string, communes: Communes): string | null {
  const mots = slug.split("-");
  const courtes = formesCourtesDe(communes);
  // Du suffixe le plus long au plus court : « saint-priest » avant « priest ».
  for (let i = 0; i < mots.length; i += 1) {
    const fin = mots.slice(i).join("-");
    // Le nom exact d'une commune l'emporte sur la forme courte d'une autre.
    if (communes.has(fin)) return fin;
    const courte = courtes.get(fin);
    if (courte !== undefined) return courte;
  }
  return null;
}

function etatDe(statut: string, palier: string): Etat {
  if (statut === "archived") return "archive";
  if (statut !== "published") return "brouillon";
  return palier === "tier_1_indexable" ? "publie_indexable" : "publie_noindex";
}

/** Pour chaque texte : la plus grande part de ses suites de mots présente dans un autre texte. */
function partsCommunes(
  ensembles: ReadonlyArray<Set<string>>,
): Array<{ part: number | null; proche: number | null }> {
  const index = new Map<string, number[]>();
  ensembles.forEach((s, i) => {
    for (const suite of s) {
      const l = index.get(suite);
      if (l) l.push(i);
      else index.set(suite, [i]);
    }
  });
  return ensembles.map((s, i) => {
    if (s.size === 0) return { part: null, proche: null };
    const communs = new Uint32Array(ensembles.length);
    for (const suite of s) for (const j of index.get(suite) ?? []) communs[j]! += 1;
    let max = 0;
    let proche: number | null = null;
    for (let j = 0; j < ensembles.length; j += 1) {
      if (j !== i && communs[j]! > max) {
        max = communs[j]!;
        proche = j;
      }
    }
    return { part: max / s.size, proche };
  });
}

export function releverArticlesVille(
  lus: ReadonlyArray<ArticleLu>,
  communes: Communes,
  tronque = false,
): ReleveArticlesVille {
  const retenus = lus.flatMap((a) => {
    const ville = villeDuSlug(a.slug, communes);
    return ville ? [{ ...a, ville }] : [];
  });
  const parts = partsCommunes(
    retenus.map((a) => shingles(a.corps.replace(/<[^>]+>/g, " "), MOTS_PAR_SUITE)),
  );
  const parEtat: Record<Etat, number> = {
    publie_indexable: 0,
    publie_noindex: 0,
    brouillon: 0,
    archive: 0,
  };
  const similitude = { forte: 0, moyenne: 0, faible: 0, nonMesuree: 0 };
  const regions = new Map<string, number>();
  const articles = retenus.map((a, i): LigneArticleVille => {
    const commune = communes.get(a.ville)!;
    const etat = etatDe(a.statut, a.palier);
    const { part, proche } = parts[i]!;
    parEtat[etat] += 1;
    regions.set(commune.region, (regions.get(commune.region) ?? 0) + 1);
    if (part === null) similitude.nonMesuree += 1;
    else if (part >= SEUIL_FORTE) similitude.forte += 1;
    else if (part >= SEUIL_MOYENNE) similitude.moyenne += 1;
    else similitude.faible += 1;
    return {
      slug: a.slug,
      ville: commune.nom,
      region: commune.region,
      etat,
      partCommune: part,
      proche: proche === null ? null : retenus[proche]!.slug,
    };
  });
  return {
    total: articles.length,
    tronque,
    parEtat,
    parRegion: [...regions]
      .map(([region, n]) => ({ region, articles: n }))
      .sort((a, b) => b.articles - a.articles || a.region.localeCompare(b.region)),
    similitude,
    articles: articles.sort((a, b) => (b.partCommune ?? -1) - (a.partCommune ?? -1)),
  };
}

export function articlesVilleActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ARTICLES_VILLE_ENABLED"] === "true";
}

/** `undefined` : éteint (bloc absent). `null` : lecture impossible. */
export async function chargerArticlesVille(
  prisma: Pick<PrismaClient, "articleTranslation">,
  env: Readonly<Record<string, string | undefined>>,
  communes: Communes,
): Promise<ReleveArticlesVille | null | undefined> {
  if (!articlesVilleActif(env)) return undefined;
  try {
    // D'abord les adresses seules ; les corps ne sont lus que pour les articles repérés.
    const adresses = await prisma.articleTranslation.findMany({
      where: { locale: "fr" },
      select: { id: true, slug: true },
      orderBy: { slug: "asc" },
    });
    const ids = adresses.filter((a) => villeDuSlug(a.slug, communes)).map((a) => a.id);
    const lignes = ids.length
      ? await prisma.articleTranslation.findMany({
          where: { id: { in: ids.slice(0, ARTICLES_MAX) } },
          select: {
            slug: true,
            body: true,
            article: { select: { status: true, indexationTier: true } },
          },
        })
      : [];
    return releverArticlesVille(
      lignes.map((l) => ({
        slug: l.slug,
        corps: l.body,
        statut: l.article.status,
        palier: l.article.indexationTier,
      })),
      communes,
      ids.length > ARTICLES_MAX,
    );
  } catch {
    return null;
  }
}
