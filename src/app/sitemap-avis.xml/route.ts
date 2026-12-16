// Sitemap dédié aux avis clients (/avis). DB-driven : hub + chaque avis publié
// (avec sa photo pour Google Images) + facettes curées (service / ville / secteur
// / département) ayant ≥ FACET_MIN_COUNT avis. FR canonique (EN désactivé).
//
// `force-dynamic` (comme sitemap-carrieres / sitemap-blog) : les avis sont 100 %
// en DB. Généré au build avec DATABASE_URL=stub → 0 avis figé. En dynamique, lit
// toujours la vraie DB au runtime → jamais figé sur le build stub.
// Référencé dans sitemap-index.xml (CUSTOM_SITEMAPS).

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import { SITE_URL, SITE_EDITORIAL_DATE } from "@/lib/seo";
import { prisma } from "@/lib/prisma";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import {
  getOffreFacets,
  getCityFacets,
  getSectorFacets,
  getDepartmentFacets,
} from "@/server/reviews/queries";
import { FACET_MIN_COUNT } from "@/lib/reviews/config";
import { isOffre } from "@/lib/reviews/offres";
import { slugFacetteOffre } from "@/lib/reviews/offre-avis";
import { isClientSectorSlug } from "@/content/sectors";
import { avisPubliesStrict } from "@/server/reviews/presence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlNode(loc: string, lastmod: string, priority: string, imageLoc?: string): string {
  const img = imageLoc
    ? `\n    <image:image>\n      <image:loc>${xmlEscape(imageLoc)}</image:loc>\n    </image:image>`
    : "";
  return `  <url>\n    <loc>${xmlEscape(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>${img}\n  </url>`;
}

export async function GET(req?: Request): Promise<Response> {
  // Règle automatique (src/content/preuves-sociales.ts) : 0 avis publié → les pages
  // /avis sont en 404, le sitemap aussi (et sitemap-index ne le liste pas).
  // Lecture stricte : une panne de base lève (503 ci-dessous), seul « aucun avis » donne 404.
  try {
    if (!(await avisPubliesStrict())) return new Response("Not found", { status: 404 });
  } catch (err) {
    if (!estPanneBase(err)) throw err;
    console.error("[sitemap-avis] échec lecture présence:", err);
    return reponseSitemap503();
  }
  let reviews: Array<{ slug: string; updatedAt: Date; photoUrl: string | null }> = [];
  let serviceFacets: { key: string; count: number }[] = [];
  let cityFacets: { key: string; count: number }[] = [];
  let sectorFacets: { key: string; count: number }[] = [];
  let deptFacets: { key: string; count: number }[] = [];
  try {
    [reviews, serviceFacets, cityFacets, sectorFacets, deptFacets] = await Promise.all([
      prisma.customerReview.findMany({
        where: { status: "published" },
        orderBy: { premierePublicationAt: { sort: "desc", nulls: "last" } },
        take: 5000,
        select: { slug: true, updatedAt: true, photoUrl: true },
      }),
      getOffreFacets(),
      getCityFacets(),
      getSectorFacets(),
      getDepartmentFacets(),
    ]);
  } catch (err) {
    // Panne ≠ « aucun avis » : 503 + Retry-After + no-store, jamais un plan réduit en 200.
    // Autre erreur (bug de code) : elle remonte.
    if (!estPanneBase(err)) throw err;
    console.error("[sitemap-avis] échec lecture DB:", err);
    console.error(`[sitemap-avis] ${new SitemapDbIndisponibleError("avis").message} — réponse 503`);
    return reponseSitemap503();
  }

  const hubLastmod =
    reviews.length > 0
      ? reviews
          .map((r) => r.updatedAt.toISOString())
          .sort()
          .at(-1)!
      : SITE_EDITORIAL_DATE;

  const urls: string[] = [];
  urls.push(urlNode(`${SITE_URL}/fr/avis`, hubLastmod, "0.8"));
  urls.push(urlNode(`${SITE_URL}/fr/avis/deposer`, SITE_EDITORIAL_DATE, "0.5"));
  // Charte « Comment nous contrôlons les avis » : page statique, toujours en ligne.
  urls.push(urlNode(`${SITE_URL}/fr/avis/charte`, SITE_EDITORIAL_DATE, "0.5"));

  for (const r of reviews) {
    const img = r.photoUrl ? `${SITE_URL}${r.photoUrl}` : undefined;
    urls.push(urlNode(`${SITE_URL}/fr/avis/${r.slug}`, r.updatedAt.toISOString(), "0.6", img));
  }

  // Facettes curées (≥ seuil) — cohérent avec le notFound() des pages facettes.
  for (const f of serviceFacets) {
    if (f.count >= FACET_MIN_COUNT && isOffre(f.key))
      urls.push(
        urlNode(`${SITE_URL}/fr/avis/service/${slugFacetteOffre(f.key)}`, hubLastmod, "0.6"),
      );
  }
  for (const f of cityFacets) {
    if (f.count >= FACET_MIN_COUNT)
      urls.push(urlNode(`${SITE_URL}/fr/avis/ville/${f.key}`, hubLastmod, "0.5"));
  }
  for (const f of sectorFacets) {
    if (f.count >= FACET_MIN_COUNT && isClientSectorSlug(f.key))
      urls.push(urlNode(`${SITE_URL}/fr/avis/secteur/${f.key}`, hubLastmod, "0.5"));
  }
  for (const f of deptFacets) {
    if (f.count >= FACET_MIN_COUNT)
      urls.push(urlNode(`${SITE_URL}/fr/avis/departement/${f.key}`, hubLastmod, "0.4"));
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>`;

  return reponseSitemapConditionnelle(req, xml, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
  });
}
