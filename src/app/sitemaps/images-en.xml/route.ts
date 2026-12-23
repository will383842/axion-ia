// Template : src/app/sitemap-images-en.xml/route.ts
//
// Sitemap Google Image 1.1 — variant EN.
// 99 % identique à `sitemap-images-fr.xml/route.ts` mais LANG = "en".
// Voir doc complète dans ce fichier-là.

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import { prisma } from "@/lib/prisma";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import { SITE_URL } from "@/lib/seo";

import {
  CACHE_TAGS,
  GALLERY_SEGMENT,
  LOCALE_BCP47,
  SITEMAP_CACHE_HEADER,
  SITEMAP_CHUNK_SIZE,
} from "@/server/image-bank/constants";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";
import { pageUrlFor, versionedImageUrl } from "@/server/image-bank/utils/paths";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";

const LANG = "en" as const;
const OTHER_LANG = "fr" as const;
const MAX_URLS = SITEMAP_CHUNK_SIZE;

export const dynamic = "force-dynamic";
export const revalidate = 3600;

// V-11 sprint UX 2026-05-22 — quand EN locale désactivé (AGENTS.md §EN locale
// désactivé 2026-05-16), retourner sitemap vide pour éviter de déclarer des URLs
// /en/gallery/ qui sont 301 vers /fr/galerie/ (gap audit V-11 P1-2 résolu).
const EN_LOCALE_ENABLED = process.env["EN_LOCALE_ENABLED"] === "true";

function emptySitemapResponse(req?: Request): Response {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
</urlset>
`;
  return reponseSitemapConditionnelle(req, body, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": SITEMAP_CACHE_HEADER,
    "X-Sitemap-Tag": CACHE_TAGS.sitemap,
    "X-Sitemap-Disabled-Reason": "en-locale-disabled",
  });
}

interface ImageRow {
  filePath: string;
  fileHash: string | null;
  updatedAt: Date;
  publishedAt: Date | null;
  createdAt: Date;
  module: string | null;
  targetCity: string | null;
  geoPlacename: string | null;
  translations: Array<{
    languageCode: string;
    slug: string;
    title: string;
    alt: string;
    description: string | null;
    aiSummary: string | null;
  }>;
}

async function fetchPublishedImages(): Promise<ImageRow[]> {
  // P2-SITEMAP-1 audit V1 verification 2026-05-16 — early-exit explicite
  // cohérence doctrine AGENTS.md / ADR 0026 (pattern knowledge-rss.ts).
  // Le Proxy Prisma couvre déjà `findMany` au build, on l'évite tout court.
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return [];
  }
  try {
    return await prisma.imageAsset.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        publishedAt: { not: null },
        translations: { some: { languageCode: LANG, isPublished: true } },
        AND: [SANS_IMAGES_RETIREES],
      },
      include: {
        translations: {
          where: { isPublished: true },
          select: {
            languageCode: true,
            slug: true,
            title: true,
            alt: true,
            description: true,
            aiSummary: true,
          },
        },
      },
      orderBy: { publishedAt: "desc" },
      take: MAX_URLS,
    });
  } catch (err) {
    // Panne ≠ « aucune image » : 503 côté route.
    if (!estPanneBase(err)) throw err;
    throw new SitemapDbIndisponibleError("images-en");
  }
}

export async function GET(req?: Request): Promise<Response> {
  if (!EN_LOCALE_ENABLED) {
    return emptySitemapResponse(req);
  }
  let rows: Awaited<ReturnType<typeof fetchPublishedImages>>;
  try {
    rows = await fetchPublishedImages();
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) {
      console.error(`[sitemap-images-en] ${err.message} — réponse 503`);
      return reponseSitemap503();
    }
    throw err;
  }

  const urlBlocks: string[] = [];

  // Sans barre finale : `/en/gallery/` répond 308 vers `/en/gallery`, et un
  // sitemap ne doit déclarer que l'URL finale (200), pas une redirection.
  const indexUrl = `${SITE_URL}/${LANG}/${GALLERY_SEGMENT[LANG]}`;
  const indexUrlOther = `${SITE_URL}/${OTHER_LANG}/${GALLERY_SEGMENT[OTHER_LANG]}`;
  urlBlocks.push(
    `  <url>
    <loc>${indexUrl}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
    <xhtml:link rel="alternate" hreflang="${LOCALE_BCP47[LANG]}" href="${indexUrl}" />
    <xhtml:link rel="alternate" hreflang="${LOCALE_BCP47[OTHER_LANG]}" href="${indexUrlOther}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${indexUrlOther}" />
  </url>`,
  );

  for (const image of rows) {
    const langTr = image.translations.find((t) => t.languageCode === LANG);
    if (!langTr) continue;
    // S2-1 : même règle que la page `/galerie/[slug]` (noindex ⇒ hors plan du site).
    if (!isGalleryPageIndexable(LANG, langTr, image)) continue;

    const pageUrl = pageUrlFor(SITE_URL, LANG, langTr.slug);
    // D3 — même URL verrouillée par l'empreinte que le DOM et le JSON-LD.
    const imageUrl = versionedImageUrl(SITE_URL, image.filePath, image);
    const lastmod = (image.updatedAt ?? image.publishedAt ?? image.createdAt).toISOString();

    const hreflang: string[] = [];
    for (const tr of image.translations) {
      const url = pageUrlFor(SITE_URL, tr.languageCode as "fr" | "en", tr.slug);
      const code = LOCALE_BCP47[tr.languageCode as "fr" | "en"] ?? tr.languageCode;
      hreflang.push(`<xhtml:link rel="alternate" hreflang="${code}" href="${url}" />`);
    }
    const frTr = image.translations.find((t) => t.languageCode === "fr");
    if (frTr) {
      hreflang.push(
        `<xhtml:link rel="alternate" hreflang="x-default" href="${pageUrlFor(SITE_URL, "fr", frTr.slug)}" />`,
      );
    }

    urlBlocks.push(
      `  <url>
    <loc>${pageUrl}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
    <image:image>
      <image:loc>${imageUrl}</image:loc>
    </image:image>
    ${hreflang.join("\n    ")}
  </url>`,
    );
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
${urlBlocks.join("\n")}
</urlset>
`;

  return reponseSitemapConditionnelle(req, body, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": SITEMAP_CACHE_HEADER,
    "X-Sitemap-Tag": CACHE_TAGS.sitemap,
  });
}
