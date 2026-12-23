// Section « ## Blog » de `llms.txt` et `llms-full.txt` (02/12/2026) : les articles publiés du
// blog, avec titre, URL et résumé court. Aucune liste en dur.
//
// 🔑 SOURCE UNIQUE : la liste des articles est celle du sitemap des articles
// (`/sitemap-blog.xml`), obtenue en appelant le MÊME builder (`sitemap({ id: "blog" })`, comme
// le fait la route du sitemap). Mêmes filtres (publié, tier 1, plancher de qualité, slugs
// routables, retrait des études de cas non conformes), mêmes URL canoniques : un article hors
// sitemap n'entre pas ici, et inversement. Seuls le titre et le résumé sont lus ensuite en base.
//
// Stub-aware (ADR 0026) : `DATABASE_URL=stub.invalid` → section vide ; les routes sont rendues à
// la demande (`force-dynamic`), le stub n’est donc jamais figé au build.
// Panne de la base : en mode `strict` (utilisé par les routes) la fonction LÈVE
// `BlogLlmsIndisponibleError` au lieu de rendre une liste vide ; la route répond alors sans
// section Blog mais en `Cache-Control: no-store`, jamais une liste incomplète mise en cache.
// Hors mode strict, une base muette donne une section absente (comportement historique).

import { propreLlms, auFormatNorme } from "@/app/_llms/faits-communs";
import sitemap from "@/app/sitemap";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/seo";
import { isRoutableArticleSlug } from "@/server/content-gen/blog/resolve-article-route";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";

export interface ArticleBlogLlms {
  readonly titre: string;
  readonly url: string;
  readonly resume: string;
}

/** Nombre maximal d'articles listés (le sitemap en admet 45 000 ; un fichier de texte non). */
export const BLOG_LLMS_MAX = 500;
const RESUME_MAX = 180;

/** `llms.txt` (un index) : au plus 12 articles récents, résumé de 80 caractères ; la liste longue va dans `llms-full.txt`. */
export const BLOG_LLMS_COURT_MAX = 12;
export const BLOG_LLMS_COURT_RESUME = 80;
/** Titre en mode court : 12 titres de 110 caractères ne doivent pas faire dépasser 3 200 caractères à la section. */
export const BLOG_LLMS_COURT_TITRE = 90;

/**
 * Un article du blog = `/fr/blog/<slug>` ; un guide pilier = `/fr/guides/<slug>` (le plan du blog
 * les émet sous leur URL canonique). Un seul segment après le dossier : les taxonomies en ont deux.
 */
const MOTIF_ARTICLE = /\/fr\/(?:blog|guides)\/([^/?#]+)$/;

/** Texte d'une ligne de liste : une seule ligne, sans crochets, borné à `max` caractères. */
export function resumeCourt(texte: string | null | undefined, max = RESUME_MAX): string {
  const t = (texte ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, max - 1);
  const dernierEspace = coupe.lastIndexOf(" ");
  return `${(dernierEspace > 60 ? coupe.slice(0, dernierEspace) : coupe).trimEnd()}…`;
}

function titreSansCrochets(titre: string): string {
  return titre.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
}

/** La base n'a pas répondu : la liste des articles ne doit être ni servie vide ni mise en cache. */
export class BlogLlmsIndisponibleError extends Error {
  constructor() {
    super("llms : lecture des articles du blog impossible (base indisponible)");
    this.name = "BlogLlmsIndisponibleError";
  }
}

export async function articlesBlogPourLlms(
  options: { strict?: boolean } = {},
): Promise<ReadonlyArray<ArticleBlogLlms>> {
  const strict = options.strict === true;
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  try {
    const entrees = await sitemap({ id: Promise.resolve("blog"), strict });
    const parSlug = new Map<string, { url: string; date: number }>();
    for (const e of entrees) {
      const m = MOTIF_ARTICLE.exec(e.url);
      const slug = m?.[1];
      if (!slug || parSlug.has(slug)) continue;
      const d = e.lastModified ? new Date(e.lastModified).getTime() : 0;
      parSlug.set(slug, { url: e.url, date: Number.isNaN(d) ? 0 : d });
    }
    if (parSlug.size === 0) return [];
    const lignes = await prisma.articleTranslation.findMany({
      where: {
        locale: "fr",
        slug: { in: [...parSlug.keys()] },
        article: { status: "published" },
      },
      select: { slug: true, title: true, excerpt: true, metaDescription: true },
    });
    const vus = new Set<string>();
    return lignes
      .filter((l) => parSlug.has(l.slug) && !vus.has(l.slug) && !!vus.add(l.slug))
      .sort((a, b) => (parSlug.get(b.slug)?.date ?? 0) - (parSlug.get(a.slug)?.date ?? 0))
      .slice(0, BLOG_LLMS_MAX)
      .map((l) => ({
        titre: titreSansCrochets(l.title),
        url: parSlug.get(l.slug)?.url ?? "",
        resume: resumeCourt(sansDocumentsInternes(l.excerpt || l.metaDescription || "")),
      }))
      .filter((a) => a.titre !== "" && a.url !== "");
  } catch {
    if (strict) throw new BlogLlmsIndisponibleError();
    return [];
  }
}

/**
 * Section « ## Blog » ; chaîne vide quand aucun article n'est publié (aucune mention du blog).
 * `court` (llms.txt) : 12 articles, résumés de 80 caractères. Titre et résumé passent par
 * `propreLlms` : un article dont le texte porte un mot ou un sujet hors canal est écarté.
 */
export function sectionBlogLlms(
  articles: ReadonlyArray<ArticleBlogLlms>,
  siteUrl: string,
  court = false,
): string {
  const site = siteUrl.replace(/\/+$/, "");
  const propres = articles
    .map((a) => ({
      ...a,
      titre: court ? resumeCourt(a.titre, BLOG_LLMS_COURT_TITRE) : a.titre,
      resume: court ? resumeCourt(a.resume, BLOG_LLMS_COURT_RESUME) : a.resume,
    }))
    .filter((a) => propreLlms(`${a.titre} ${a.resume}`))
    .slice(0, court ? BLOG_LLMS_COURT_MAX : BLOG_LLMS_MAX);
  if (propres.length === 0) return "";
  const lignes = propres.map((a) => `- [${a.titre}](${a.url})${a.resume ? `: ${a.resume}` : ""}`);
  const entete = [
    `- [Tous les articles](${site}/fr/blog): le blog d’Axion-IA.com, du plus récent au plus ancien.`,
    `- [Flux RSS](${site}/fr/blog/feed.xml): les derniers articles du blog.`,
    ...(court
      ? [
          `- [Plan du site des articles](${site}/sitemap-blog.xml): la liste complète des articles publiés.`,
        ]
      : []),
  ];
  return auFormatNorme(`## Blog\n\n${[...entete, ...lignes].join("\n")}\n\n`);
}

/** `llms.txt` (un index) : au plus 8 actualités récentes ; la liste longue va dans `llms-full.txt`. */
export const ACTUALITES_LLMS_COURT_MAX = 8;
export const ACTUALITES_LLMS_MAX = 100;

/**
 * Actualités publiées et indexables (`/fr/actualites/<slug>`), de la plus récente à la plus ancienne.
 * Même règle que `sitemap-news.xml` (publié, tier 1, `isNews`), sans la fenêtre de 48 h : l'index
 * llms est une liste de référence, pas un flux de fraîcheur. Panne de base : liste vide (la section
 * est alors absente ; le blog, lui, signale la panne en `no-store`).
 */
export async function actualitesPourLlms(): Promise<ReadonlyArray<ArticleBlogLlms>> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  try {
    const lignes = await prisma.articleTranslation.findMany({
      where: {
        locale: "fr",
        article: { status: "published", isNews: true, indexationTier: "tier_1_indexable" },
      },
      orderBy: { article: { publishedAt: "desc" } },
      take: ACTUALITES_LLMS_MAX * 2,
      select: { slug: true, title: true, excerpt: true, metaDescription: true },
    });
    const site = SITE_URL.replace(/\/+$/, "");
    const vus = new Set<string>();
    return lignes
      .filter((l) => isRoutableArticleSlug(l.slug) && !vus.has(l.slug) && !!vus.add(l.slug))
      .slice(0, ACTUALITES_LLMS_MAX)
      .map((l) => ({
        titre: titreSansCrochets(l.title),
        url: `${site}/fr/actualites/${l.slug}`,
        resume: resumeCourt(sansDocumentsInternes(l.excerpt || l.metaDescription || "")),
      }))
      .filter((a) => a.titre !== "");
  } catch {
    return [];
  }
}

/** Section « ## Actualités » ; chaîne vide sans actualité publiée. Même filtre `propreLlms` que le blog. */
export function sectionActualitesLlms(
  actualites: ReadonlyArray<ArticleBlogLlms>,
  _siteUrl: string,
  court = false,
): string {
  const propres = actualites
    .map((a) => ({
      ...a,
      titre: court ? resumeCourt(a.titre, BLOG_LLMS_COURT_TITRE) : a.titre,
      resume: court ? resumeCourt(a.resume, BLOG_LLMS_COURT_RESUME) : a.resume,
    }))
    .filter((a) => propreLlms(`${a.titre} ${a.resume}`))
    .slice(0, court ? ACTUALITES_LLMS_COURT_MAX : ACTUALITES_LLMS_MAX);
  if (propres.length === 0) return "";
  const lignes = propres.map((a) => `- [${a.titre}](${a.url})${a.resume ? `: ${a.resume}` : ""}`);
  // Pas d'en-tête « Toutes les actualités » : ce lien est déjà dans « Ressources de référence »
  // (llms.txt) et dans llms-full.txt ; le répéter violerait le contrat « aucun doublon ».
  return auFormatNorme(`## Actualités\n\n${lignes.join("\n")}\n\n`);
}
