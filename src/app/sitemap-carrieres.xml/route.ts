// Sitemap dédié aux offres d'emploi (/carrieres). DB-driven : n'émet que les
// offres publiées, non pourvues, tier_1 et non expirées. lastmod = updatedAt de
// l'offre. Une image n'est déclarée que si notre site la sert (sitemap-image 1.1). Référencé dans
// sitemap-index.xml (CUSTOM_SITEMAPS). FR canonique (EN désactivé).
//
// `force-dynamic` (2026-07-03) : ce sitemap est DB-driven ET rarement visité.
// Avec `revalidate`, la version générée AU BUILD (DATABASE_URL=stub → 0 offre)
// restait figée et servie à Google → les 45 offres étaient absentes du sitemap
// (bug d'indexation). En dynamique, il lit toujours la vraie DB au runtime, donc
// jamais figé sur le build stub.

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import { lecteurLastmod, texteLastmod } from "@/lib/seo/lastmod-reel";
import { SITE_URL, SITE_EDITORIAL_DATE } from "@/lib/seo";
import { prisma } from "@/lib/prisma";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import { SLUGS_OFFRES_REDIRIGEES } from "@/lib/careers/job-offers";
import type { JobOffer } from "../../../prisma/generated/client";
import { careerImage } from "@/content/careers/careers-images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Échappe les entités XML (une adresse d'image peut contenir `&`). */
function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(req?: Request): Promise<Response> {
  let rows: Array<
    Pick<JobOffer, "slug" | "updatedAt" | "validThrough" | "status" | "filledAt" | "indexationTier">
  > = [];
  try {
    rows = await prisma.jobOffer.findMany({
      where: { status: "published", filledAt: null, indexationTier: "tier_1_indexable" },
      select: {
        slug: true,
        updatedAt: true,
        validThrough: true,
        status: true,
        filledAt: true,
        indexationTier: true,
      },
    });
  } catch (err) {
    // Panne ≠ « aucune offre » : 503 + Retry-After + no-store, jamais un plan vide en 200.
    // (Au build stub, le Proxy Prisma rend [] sans lever : plan vide valide.)
    if (!estPanneBase(err)) throw err;
    console.error("[sitemap-carrieres] jobOffer.findMany a échoué:", err);
    console.error(
      `[sitemap-carrieres] ${new SitemapDbIndisponibleError("carrieres").message} — réponse 503`,
    );
    return reponseSitemap503();
  }
  // Même règle que la page (ouverte, tier 1, sans redirection, non expirée). Un vivier reste
  // en ligne, 200 et indexable : il garde son URL au plan (seul le JobPosting est retiré).
  // Statut, pourvue et palier sont déjà filtrés par la requête ci-dessus.
  const maintenant = Date.now();
  const offers = rows.filter(
    (r) =>
      !SLUGS_OFFRES_REDIRIGEES.includes(r.slug) &&
      (!r.validThrough || r.validThrough.getTime() >= maintenant),
  );

  const hubLastmod =
    offers.length > 0
      ? offers
          .map((o) => o.updatedAt.toISOString())
          .sort()
          .at(-1)!
      : SITE_EDITORIAL_DATE;

  // K8 : dates réelles (éteint : la date actuelle).
  const hub = `${SITE_URL}/fr/carrieres`;
  const lastmodPour = await lecteurLastmod([hub, ...offers.map((o) => `${hub}/${o.slug}`)]);

  const urls: string[] = [];
  urls.push(
    `  <url>\n    <loc>${hub}</loc>\n    <lastmod>${texteLastmod(lastmodPour(hub, hubLastmod))}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`,
  );
  for (const o of offers) {
    // P-sitemap-7 (D-Q2) : seule une image servie par notre site est déclarée ; l'image d'un tiers reste
    // affichée sur la page, sans entrer au plan.
    const src = careerImage(o.slug).url;
    const image = src.startsWith(`${SITE_URL}/`)
      ? `\n    <image:image>\n      <image:loc>${xmlEscape(src)}</image:loc>\n    </image:image>`
      : "";
    urls.push(
      `  <url>\n    <loc>${hub}/${o.slug}</loc>\n    <lastmod>${texteLastmod(lastmodPour(`${hub}/${o.slug}`, o.updatedAt))}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>${image}\n  </url>`,
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>`;

  return reponseSitemapConditionnelle(req, xml, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
  });
}
