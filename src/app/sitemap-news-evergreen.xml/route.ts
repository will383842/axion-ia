// Sitemap « news evergreen » — découverte long-tail des actualités IA vieillies.
//
// PROBLÈME résolu (audit maillage/indexation 2026-07-03) : les Articles
// `isNews=true` n'apparaissent QUE dans `app/sitemap-news.xml/route.ts`, dont la
// fenêtre Google News est STRICTE (48h). Passé 48h, ces actus disparaissent de
// TOUS les sitemaps XML : le sub-sitemap blog (`sitemap.ts` → `buildBlogSitemap`)
// exclut explicitement `isNews:true`. Résultat : des actus indexables mais âgées
// de > 48h ne sont plus découvrables par aucun sitemap (crawl-orphelines).
//
// SOLUTION : ce sub-sitemap émet un `<urlset>` STANDARD (PAS le namespace
// `xmlns:news` — ce n'est pas pour Google News mais pour la découverte organique
// long-tail) couvrant les actus `tier_1_indexable` publiées dans les ~90 derniers
// jours. Il prolonge la fenêtre de découverte bien au-delà des 48h de Google News
// sans jamais dupliquer/contredire le sitemap-news (namespaces + finalités
// distincts). Passé 90 jours, le worker archive l'actu (tier-3) et la page rend
// une « pierre tombale » en 200 + `noindex, nofollow` : elle n'est plus annoncée ici non
// plus (crawl-budget concentré sur le récent).
//
// Route Handler XML brut (la convention Next 16 `MetadataRoute.Sitemap` reste
// utilisable ici, mais on reste homogène avec les autres sub-sitemaps custom DB-
// driven — `sitemap-images-blog.xml`, `sitemap-carrieres.xml` — pour partager le
// même garde stub.invalid + le même shaping XML). Référencé dans
// `app/sitemap-index.xml` (CUSTOM_SITEMAPS).
//
// Portée : Articles `isNews=true`, `status='published'`, `tier_1_indexable`,
// `publishedAt >= now - 90j`. FR uniquement (EN désactivé 301→FR). URL canonique
// `${SITE_URL}/fr/actualites/${slug}`.
//
// Fail-soft + stub-safe (ADR 0026) : `<urlset>` vide valide si DB absente / build
// stub (le garde `stub.invalid` retourne [] avant même le call Prisma).

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import { lecteurLastmod, texteLastmod } from "@/lib/seo/lastmod-reel";
import { prisma } from "@/lib/prisma";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import { SITE_URL } from "@/lib/seo";
import { escapeXml } from "@/lib/xml";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 3600;

// Fenêtre evergreen : ~90 jours (bien au-delà des 48h Google News). Au-delà,
// l'actu est archivée (page « retirée » en noindex) et sort de ce sitemap.
const EVERGREEN_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

// Cap défensif (best-practice ≤ 1000 URLs/sub-sitemap, cohérent avec les autres
// sub-sitemaps custom). ~90 jours d'actus IA restent très en-dessous de ce cap.
const MAX_URLS = 1000;

interface Row {
  publishedAt: Date | null;
  translations: Array<{ slug: string; updatedAt: Date }>;
}

async function fetchRecentNews(): Promise<Row[]> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return [];
  const cutoff = new Date(Date.now() - EVERGREEN_WINDOW_MS);
  try {
    return await prisma.article.findMany({
      where: {
        status: "published",
        isNews: true,
        indexationTier: "tier_1_indexable",
        publishedAt: { gte: cutoff },
      },
      select: {
        publishedAt: true,
        translations: { where: { locale: "fr" }, select: { slug: true, updatedAt: true }, take: 1 },
      },
      orderBy: { publishedAt: "desc" },
      take: MAX_URLS,
    });
  } catch (err) {
    if (!estPanneBase(err)) throw err;
    // Panne (table absente, base injoignable) ≠ « aucune actu » : 503 côté route,
    // et l'index (qui appelle la même fonction) répond 503 lui aussi.
    throw new SitemapDbIndisponibleError("news-evergreen");
  }
}

/**
 * Entrées evergreen (actus `isNews` tier-1 publiées dans les ~90 derniers jours)
 * déjà transformées en `{ loc, lastmod }`. Exportée pour le gating anti-vide de
 * `app/sitemap-index.xml` (on ne référence ce sitemap dans l'index QUE s'il émet
 * ≥ 1 URL — sinon Google lit un `<urlset>` vide et le flagge « url manquante »).
 * Cohérence index↔route garantie : les deux appellent CETTE fonction.
 */
export async function listEvergreenNewsEntries(): Promise<Array<{ loc: string; lastmod: string }>> {
  const rows = await fetchRecentNews();
  const entries: Array<{ loc: string; lastmod: string }> = [];
  for (const row of rows) {
    const t = row.translations[0];
    if (!t?.slug) continue;
    const loc = escapeXml(`${SITE_URL}/fr/actualites/${t.slug}`);
    // lastmod = updatedAt de la traduction (même date que la page et son JSON-LD), fallback publishedAt.
    const lastmod = (t.updatedAt ?? row.publishedAt ?? new Date(0)).toISOString();
    entries.push({ loc, lastmod });
  }
  return entries;
}

export async function GET(req?: Request): Promise<Response> {
  let entries: Awaited<ReturnType<typeof listEvergreenNewsEntries>>;
  try {
    entries = await listEvergreenNewsEntries();
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) {
      console.error(`[sitemap-news-evergreen] ${err.message} — réponse 503`);
      return reponseSitemap503();
    }
    throw err;
  }
  // K8 : dates réelles (éteint : la date actuelle).
  const lastmodPour = await lecteurLastmod(entries.map((e) => e.loc));
  const urlBlocks = entries.map(
    ({ loc, lastmod }) =>
      `  <url>
    <loc>${loc}</loc>
    <lastmod>${texteLastmod(lastmodPour(loc, lastmod))}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`,
  );

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlBlocks.join("\n")}
</urlset>
`;

  return reponseSitemapConditionnelle(req, body, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
  });
}
