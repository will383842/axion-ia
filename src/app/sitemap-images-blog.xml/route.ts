// Sitemap Google Image 1.1 — images des ARTICLES de blog (audit maillage/indexation
// 2026-07-03). Comble le seul manque images identifié : les visuels d'articles
// (Article.featuredImage) n'étaient annoncés dans AUCUN sitemap image (galerie,
// pages services et bannières villes étaient couvertes ; pas le blog).
//
// Route Handler XML brut (le namespace image: n'est pas supporté par la
// convention Next 16 metadata), modelé sur `app/sitemaps/images-fr.xml`.
// Référencé dans `app/sitemap-index.xml` (CUSTOM_SITEMAPS).
//
// Portée : MÊMES articles que `sitemap-blog.xml` (filtre et contrôle d'honnêteté des études de
// cas partagés, `lib/seo/indexabilite-plan.ts`), avec leur photo (anciens articles) ou l'illustration de rubrique (nouveaux) ;
// `image:title` et `image:caption` (dépréciées par Google) ne sont plus émises : une URL de page
// absente du plan blog ne doit pas figurer ici (07/12/2026 : 28 études de cas `noindex`). FR
// uniquement (EN désactivé 301→FR). Route par type : guide-* → /guides, sinon
// /blog (parité avec le routage href du reste du site). Image absolue : URL
// externe (héros Unsplash) telle quelle, sinon préfixée par SITE_URL.
//
// Fail-soft + stub-safe (ADR 0026) : XML vide valide si DB absente / build stub.

import type { Prisma } from "../../../prisma/generated/client";
import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import { prisma } from "@/lib/prisma";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import {
  ARTICLE_PLAN_BLOG_WHERE,
  articleEstAuPlanBlog,
  segmentArticleAuPlan,
} from "@/lib/seo/indexabilite-plan";
import { slugsCasNonConformes } from "@/server/content-gen/quality/controle-cas-io";
import { SITE_URL } from "@/lib/seo";
import { urlIllustrationArticle } from "@/lib/seo/illustration-article";
import { escapeXml } from "@/lib/xml";
import { estUrlPhotoUnsplash, photoAffichable } from "@/lib/images/photo-unsplash";
import { sansPhotoCachee } from "@/lib/galerie/photo-article-cachee";
import { URLS_PAR_PAGE, decoupageActif, nombreDePages } from "@/lib/seo/sitemap-decoupage";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

const MAX_URLS = 1000;

interface Row {
  category: { slug: string } | null;
  featuredImage: string | null;
  featuredImageAltFr: string | null;
  featuredImagePhotographerName: string | null;
  featuredImagePhotographerUrl: string | null;
  publishedAt: Date | null;
  templateVariant: string | null;
  translations: Array<{ slug: string; title: string; updatedAt: Date }>;
}

/**
 * Découpage (P-sitemap-5) : les plus anciens d'abord, pour qu'une nouveauté ne fasse sauter aucune
 * adresse d'une page à l'autre. Éteint : les 1 000 plus récents, comme avant.
 */
function ordreEtTranche(page: number): {
  orderBy: Prisma.ArticleOrderByWithRelationInput[];
  skip?: number;
  take: number;
} {
  if (!decoupageActif()) return { orderBy: [{ publishedAt: "desc" }], take: MAX_URLS };
  return {
    orderBy: [{ publishedAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * URLS_PAR_PAGE,
    take: URLS_PAR_PAGE,
  };
}

async function fetchArticles(page: number): Promise<Row[]> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return [];
  try {
    return await prisma.article.findMany({
      where: {
        ...ARTICLE_PLAN_BLOG_WHERE,
      },
      select: {
        category: { select: { slug: true } },
        featuredImage: true,
        featuredImageAltFr: true,
        featuredImagePhotographerName: true,
        featuredImagePhotographerUrl: true,
        publishedAt: true,
        templateVariant: true,
        translations: {
          where: { locale: "fr" },
          select: { slug: true, title: true, updatedAt: true },
          take: 1,
        },
      },
      ...ordreEtTranche(page),
    });
  } catch (err) {
    // Panne ≠ « aucune image » : la route répond 503 (jamais un plan vide en 200).
    if (!estPanneBase(err)) throw err;
    throw new SitemapDbIndisponibleError("images-blog");
  }
}

/**
 * URL absolue de l'image, TOUJOURS servie par notre domaine.
 *
 * 🔴 GEO-101 (audit GEO/AEO 2026-08-14) — mesuré en production le 2026-08-16 :
 * **133 `<image:loc>` sur 133** pointaient `images.unsplash.com`. Le corpus
 * éditorial cédait donc l'intégralité de sa valeur d'indexation image à un hôte
 * tiers : c'est unsplash.com qui capitalisait les impressions Google Images de
 * nos articles, pas axion-ia.com.
 *
 * Les images distantes passent désormais par l'optimiseur du domaine, qui est
 * exactement ce que le DOM affiche déjà. Trois conditions vérifiées avant de
 * poser ce correctif :
 *   1. `images.unsplash.com` est autorisé dans `images.remotePatterns` — sans
 *      quoi l'optimiseur répondrait 400 ;
 *   2. `Allow: /_next/image` est présent dans les douze blocs de `robots.txt` —
 *      sans quoi on déclarerait une URL interdite au crawl ;
 *   3. essai réel en production sur une des 133 URLs :
 *      `GET /_next/image?url=…&w=1200&q=75` → **200, image/jpeg, 44 Ko**.
 *
 * `w=1200` et non 1080 : c'est le plancher de Google Discover, que les sources
 * Unsplash (`w=1080`) ne franchissaient pas.
 *
 * ⚠️ Aucune `<image:license>` n'est émise par ce sitemap, et il ne faut PAS en
 * ajouter : ces photos sont des tierces (GEO-037). Les servir depuis notre
 * domaine ne nous en donne pas les droits.
 */
const LARGEUR_DECLAREE = 1200;

function absoluteImage(src: string): string {
  if (!src.startsWith("http")) {
    return `${SITE_URL}${src.startsWith("/") ? "" : "/"}${src}`;
  }
  return `${SITE_URL}/_next/image?url=${encodeURIComponent(src)}&w=${LARGEUR_DECLAREE}&q=75`;
}

/** Actualités indexables (même fenêtre que `sitemap-news-evergreen.xml`, ~90 jours). */
const FENETRE_ACTUALITES_MS = 90 * 24 * 60 * 60 * 1000;

interface LigneActualite {
  slug: string;
  updatedAt: Date;
  article: {
    featuredImage: string | null;
    featuredImagePhotographerName: string | null;
    featuredImagePhotographerUrl: string | null;
    publishedAt: Date | null;
    category: { slug: string } | null;
  };
}

/**
 * Actualités (`isNews`), exclues du plan blog mais indexables : leur image d'en-tête (photo des
 * anciennes, illustration de rubrique des nouvelles) est déclarée ici aussi (audit P10).
 * Lecture par la traduction, pour ne pas toucher à la requête du plan blog ci-dessus.
 */
async function fetchActualites(): Promise<LigneActualite[]> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return [];
  try {
    return await prisma.articleTranslation.findMany({
      where: {
        locale: "fr",
        article: {
          status: "published",
          isNews: true,
          indexationTier: "tier_1_indexable",
          publishedAt: { gte: new Date(Date.now() - FENETRE_ACTUALITES_MS) },
        },
      },
      select: {
        slug: true,
        updatedAt: true,
        article: {
          select: {
            featuredImage: true,
            featuredImagePhotographerName: true,
            featuredImagePhotographerUrl: true,
            publishedAt: true,
            category: { select: { slug: true } },
          },
        },
      },
      orderBy: { article: { publishedAt: "desc" } },
      take: MAX_URLS,
    });
  } catch {
    return [];
  }
}

/**
 * L'image d'en-tête est-elle sur la page ? Une photo Unsplash l'est seulement avec un crédit
 * complet (`photoAffichable`) ; toute autre image (chemin local, autre hôte) ne change pas.
 */
function photoDeLaPage(
  src: string | null,
  credit: { nom: string | null; url: string | null },
): boolean {
  if (!src) return false;
  return !estUrlPhotoUnsplash(src) || photoAffichable(src, credit);
}

function blocUrl(pageUrl: string, lastmod: string, imageUrl: string): string {
  return `  <url>
    <loc>${pageUrl}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
    <image:image>
      <image:loc>${escapeXml(imageUrl)}</image:loc>
    </image:image>
  </url>`;
}

/** Nombre de pages du plan, pour l'index. Panne de base → `SitemapDbIndisponibleError`. */
export async function compterPagesImagesBlog(): Promise<number> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return 1;
  try {
    return nombreDePages(await prisma.article.count({ where: { ...ARTICLE_PLAN_BLOG_WHERE } }));
  } catch (err) {
    if (!estPanneBase(err)) throw err;
    throw new SitemapDbIndisponibleError("images-blog");
  }
}

export async function GET(req?: Request): Promise<Response> {
  return repondreImagesBlog(1, req);
}

export async function repondreImagesBlog(page: number, req?: Request): Promise<Response> {
  let rows: Awaited<ReturnType<typeof fetchArticles>>;
  try {
    rows = await fetchArticles(page);
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) {
      console.error(`[sitemap-images-blog] ${err.message} — réponse 503`);
      return reponseSitemap503();
    }
    throw err;
  }
  if (page > 1 && rows.length === 0) return new Response("Not Found", { status: 404 });
  // Les actualités (fenêtre de 90 jours) restent en page 1.
  const actualites = page === 1 ? await fetchActualites() : [];
  const casMasques = await slugsCasNonConformes();
  const urlBlocks: string[] = [];

  // Une photo cachée de la banque : comme sans photo, on déclare l'illustration.
  for (const a of rows.map(sansPhotoCachee)) {
    const tr = a.translations[0];
    if (!tr?.slug) continue;
    if (!articleEstAuPlanBlog(tr.slug, casMasques)) continue;
    const segment = segmentArticleAuPlan(tr.slug, a.templateVariant);
    const pageUrl = `${SITE_URL}/fr/${segment}/${tr.slug}`;
    // Ancien article : sa photo. Nouvel article (sans photo) : l'illustration de sa rubrique,
    // la même que l'en-tête, l'og:image et le JSON-LD (une seule image par article, audit M1).
    // F122 : une photo Unsplash sans crédit complet n'est pas sur la page : on déclare l'illustration.
    const imageUrl = photoDeLaPage(a.featuredImage, {
      nom: a.featuredImagePhotographerName,
      url: a.featuredImagePhotographerUrl,
    })
      ? absoluteImage(a.featuredImage as string)
      : absoluteImage(urlIllustrationArticle(a.category?.slug));
    const lastmod = (tr.updatedAt ?? a.publishedAt ?? new Date(0)).toISOString();

    urlBlocks.push(blocUrl(pageUrl, lastmod, imageUrl));
  }

  for (const t of actualites) {
    if (!t.slug || t.slug.includes("/")) continue;
    const a = sansPhotoCachee(t.article);
    const imageUrl = photoDeLaPage(a.featuredImage, {
      nom: a.featuredImagePhotographerName,
      url: a.featuredImagePhotographerUrl,
    })
      ? absoluteImage(a.featuredImage as string)
      : absoluteImage(urlIllustrationArticle(a.category?.slug));
    const lastmod = (t.updatedAt ?? a.publishedAt ?? new Date(0)).toISOString();
    urlBlocks.push(blocUrl(`${SITE_URL}/fr/actualites/${t.slug}`, lastmod, imageUrl));
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
${urlBlocks.join("\n")}
</urlset>
`;

  return reponseSitemapConditionnelle(req, body, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
  });
}
