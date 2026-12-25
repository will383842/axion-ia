// Template : src/app/sitemap-images-fr.xml/route.ts
//
// Sitemap Google Image 1.1 — Route Handler XML brut.
//
// Pourquoi un Route Handler custom et pas `app/sitemap.ts` :
//   La convention Next 16 metadata `MetadataRoute.Sitemap` ne supporte pas
//   le namespace `xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"`
//   requis par Google Image Sitemap. Sans ce namespace + les balises
//   `<image:image>`, Google n'enrichit pas l'indexation Images.
//   Pattern identique à `app/sitemap-news.xml/route.ts` (audit Sitemap+IndexNow
//   2026-05-15 AGENT 4 §4.1.3 P0-3).
//
// Référencé manuellement dans `app/sitemap-index.xml/route.ts` (CUSTOM_SITEMAPS).
//
// Spec Google Image Sitemap 1.1 :
//   https://developers.google.com/search/docs/crawling-indexing/sitemaps/image-sitemaps
//   - `<image:loc>` URL absolue de l'image (obligatoire)
//   - title, caption, geo_location et license : dépréciés par Google (2022), volontairement absents.
//   - Cap 1 000 images / URL parent, 50 000 URLs / sitemap, 50 MB / fichier non-compressé.
//
// Fail-soft : si table `image_assets` absente (P2021 bootstrap) ou aucune image
// publiée → XML vide valide (sitemap-index ignore proprement).

import type { Prisma } from "../../../../prisma/generated/client";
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
  SITEMAP_CACHE_HEADER,
  SITEMAP_CHUNK_SIZE,
} from "@/server/image-bank/constants";
import { isGalleryPageIndexable, slugCanoniqueJumelle } from "@/server/image-bank/indexabilite";
import { pageUrlFor, versionedImageUrl } from "@/server/image-bank/utils/paths";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { escapeXml } from "@/lib/xml";
import { entreesEpinglesSitemap, lireEpinglesPourSitemap } from "@/server/epingles/sitemap";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import {
  dateLaPlusRecente,
  vuesIndexablesDatees,
  type ImageDeVue,
} from "@/lib/galerie/vues-indexables";
import { URLS_PAR_PAGE, decoupageActif, nombreDePages } from "@/lib/seo/sitemap-decoupage";

const LANG = "fr" as const;
const OTHER_LANG = "en" as const;

// Audit GSC 2026-06-05 A-04 (Invariant #1) — ce Route Handler XML brut ne passe pas
// par `filterEnIfDisabled` (app/sitemap.ts). Sans ce garde, il émettait des
// `hreflang="en"` vers /en/gallery/* alors que EN est désactivé (301→FR), créant
// une fuite EN dans un signal d'indexation. On conditionne donc toute émission EN
// au flag. Togglable : EN_LOCALE_ENABLED=true ré-émet les alternates EN.
const EN_ENABLED = process.env["EN_LOCALE_ENABLED"] === "true";

// Cap soft 1 000 URLs/chunk (best practice 2026, cf. `app/sitemap.ts`).
// Chunking explicit non implémenté V1 (volume galerie attendu < 1 000).
// V1.5+ : si volume > 1 000 → activer chunking dynamique
// `sitemap-images-fr-1.xml`, `-2.xml`... via dossier dynamique `[chunk]/`.
const MAX_URLS = SITEMAP_CHUNK_SIZE;

// `force-dynamic` (volume galerie variable + revalidateTag depuis admin actions).
// Cache CDN 1h derrière Cloudflare via `Cache-Control` header.
export const dynamic = "force-dynamic";
export const revalidate = 3600;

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

/**
 * Découpage (P-sitemap-5) : tout est lu (le hub et ses vues comptent toutes les images), les plus
 * anciennes d'abord, puis découpé par pages. Éteint : les 1 000 plus récentes, comme avant.
 */
function ordreEtPlafond(): {
  orderBy: Prisma.ImageAssetOrderByWithRelationInput[];
  take?: number;
} {
  if (!decoupageActif()) return { orderBy: [{ publishedAt: "desc" }], take: MAX_URLS };
  return { orderBy: [{ publishedAt: "asc" }, { id: "asc" }] };
}

async function fetchPublishedImages(): Promise<ImageRow[]> {
  // P2-SITEMAP-1 audit V1 verification 2026-05-16 — early-exit explicite
  // cohérence doctrine AGENTS.md / ADR 0026 (pattern knowledge-rss.ts +
  // knowledge-sitemap.ts). Le Proxy Prisma `src/lib/prisma.ts` couvre
  // déjà `findMany` au build GH Actions (retourne `[]`), mais on évite
  // même l'instanciation lazy du client pour clarté.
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
      ...ordreEtPlafond(),
    });
  } catch (err) {
    // Panne ≠ « aucune image » : 503 côté route.
    if (!estPanneBase(err)) throw err;
    throw new SitemapDbIndisponibleError("images-fr");
  }
}

/** `image:loc` déjà portées par `sitemap-images-services.xml` (manifeste statique, `/illustrations/…`). */
function imagesDuPlanDesServices(): Set<string> {
  const loc = new Set<string>();
  for (const page of PAGE_IMAGES_MANIFEST)
    for (const i of page.images) loc.add(`${SITE_URL}${i.src}`);
  return loc;
}

/**
 * Lot S-4 — images d'épingle posées sur des pages (plan § 4.2). Un `<url>` par page, avec
 * exactement les images qu'elle affiche. Vide tant que l'interrupteur est éteint.
 */
async function blocsEpingles(): Promise<string[]> {
  const lignes = await lireEpinglesPourSitemap();
  if (lignes.length === 0) return [];
  const entrees = entreesEpinglesSitemap(lignes, { dejaDeclarees: imagesDuPlanDesServices() });
  return entrees.map(
    (e) => `  <url>
    <loc>${escapeXml(`${SITE_URL}${e.chemin}`)}</loc>
    <lastmod>${e.lastmod}</lastmod>
${e.images
  .map(
    (i) => `    <image:image>
      <image:loc>${escapeXml(i.loc)}</image:loc>
      <image:title>${escapeXml(i.title)}</image:title>
      <image:caption>${escapeXml(i.caption)}</image:caption>
      <image:license>${escapeXml(i.license)}</image:license>
    </image:image>`,
  )
  .join("\n")}
  </url>`,
  );
}

/** Images retenues (même règle que la page `/galerie/[slug]`) : base de tous les `lastmod`. */
function retenir(rows: ImageRow[]) {
  const retenues: Array<{ row: ImageRow; tr: ImageRow["translations"][number]; date: Date }> = [];
  for (const image of rows) {
    const langTr = image.translations.find((t) => t.languageCode === LANG);
    if (!langTr) continue;
    // S2-1 : même règle que la page `/galerie/[slug]` (noindex ⇒ hors plan du site).
    if (!isGalleryPageIndexable(LANG, langTr, image)) continue;
    retenues.push({
      row: image,
      tr: langTr,
      date: image.updatedAt ?? image.publishedAt ?? image.createdAt,
    });
  }
  return retenues;
}

/** Nombre de pages du plan, pour l'index. Panne de base → `SitemapDbIndisponibleError`. */
export async function compterPagesImagesFr(): Promise<number> {
  return nombreDePages(retenir(await fetchPublishedImages()).length);
}

export async function GET(req?: Request): Promise<Response> {
  return repondreImagesFr(1, req);
}

export async function repondreImagesFr(page: number, req?: Request): Promise<Response> {
  let rows: Awaited<ReturnType<typeof fetchPublishedImages>>;
  try {
    rows = await fetchPublishedImages();
  } catch (err) {
    if (err instanceof SitemapDbIndisponibleError) {
      console.error(`[sitemap-images-fr] ${err.message} — réponse 503`);
      return reponseSitemap503();
    }
    throw err;
  }

  const retenues = retenir(rows);
  const pageDImages = decoupageActif()
    ? retenues.slice((page - 1) * URLS_PAR_PAGE, page * URLS_PAR_PAGE)
    : retenues;
  if (page > 1 && pageDImages.length === 0) return new Response("Not Found", { status: 404 });
  const pourVues: ImageDeVue[] = retenues.map((r) => ({
    slug: r.tr.slug,
    module: r.row.module,
    targetCity: r.row.targetCity,
    geoPlacename: r.row.geoPlacename,
    date: r.date,
  }));

  const urlBlocks: string[] = [];

  // Le hub et ses vues restent en page 1.
  if (page === 1) {
    // Index galerie (page liste)
    // Sans barre finale : `/fr/galerie/` répondait 308 vers `/fr/galerie`, et un
    // sitemap ne doit déclarer que l'URL finale (200), pas une redirection.
    const indexUrl = `${SITE_URL}/${LANG}/${GALLERY_SEGMENT[LANG]}`;
    const indexUrlOther = `${SITE_URL}/${OTHER_LANG}/${GALLERY_SEGMENT[OTHER_LANG]}`;
    const indexAlternates = [
      `<xhtml:link rel="alternate" hreflang="${LANG}" href="${indexUrl}" />`,
      // A-04 : alternate EN émis seulement si EN réactivé (sinon fuite vers 301).
      ...(EN_ENABLED
        ? [`<xhtml:link rel="alternate" hreflang="${OTHER_LANG}" href="${indexUrlOther}" />`]
        : []),
      `<xhtml:link rel="alternate" hreflang="x-default" href="${indexUrl}" />`,
    ];
    // Hub : `lastmod` = image la plus récente ; sans image (base absente au build), pas de date inventée.
    const dateHub = dateLaPlusRecente(pourVues);
    urlBlocks.push(
      `  <url>
      <loc>${indexUrl}</loc>${dateHub ? `\n    <lastmod>${dateHub.toISOString()}</lastmod>` : ""}
      ${indexAlternates.join("\n    ")}
    </url>`,
    );

    // Vues « voir tout » indexables du hub (rubriques, tâches, régions) : seulement celles qui ont
    // au moins une image, chacune datée de son image la plus récente.
    for (const vue of vuesIndexablesDatees(pourVues)) {
      urlBlocks.push(
        `  <url>
      <loc>${indexUrl}${vue.chemin.replace(/&/g, "&amp;")}</loc>
      <lastmod>${vue.lastmod.toISOString()}</lastmod>
    </url>`,
      );
    }
  }

  // Fiches françaises lues : une jumelle ne s'efface que si sa principale y est et s'indexe.
  const fichesFr = new Map(
    rows.flatMap((image) => {
      const tr = image.translations.find((t) => t.languageCode === LANG);
      return tr ? [[tr.slug, { ...tr, image }] as const] : [];
    }),
  );

  for (const { row: image, tr: langTr, date } of pageDImages) {
    // Image jumelle : sa canonique est la fiche principale, seule annoncée (page et image).
    if (await slugCanoniqueJumelle(langTr.slug, (s) => fichesFr.get(s) ?? null)) continue;

    const pageUrl = pageUrlFor(SITE_URL, LANG, langTr.slug);
    // D3 — même URL verrouillée par l'empreinte que le DOM et le JSON-LD.
    const imageUrl = versionedImageUrl(SITE_URL, image.filePath, image);
    const lastmod = date.toISOString();

    // Hreflang alternates pour toutes les translations publiées de cette image
    const hreflang: string[] = [];
    for (const tr of image.translations) {
      // A-04 : ne pas émettre d'alternate EN quand EN est désactivé (fuite → 301).
      if (!EN_ENABLED && tr.languageCode !== "fr") continue;
      const url = pageUrlFor(SITE_URL, tr.languageCode as "fr" | "en", tr.slug);
      hreflang.push(`<xhtml:link rel="alternate" hreflang="${tr.languageCode}" href="${url}" />`);
    }
    // x-default = FR si dispo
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
    <image:image>
      <image:loc>${imageUrl}</image:loc>
    </image:image>
    ${hreflang.join("\n    ")}
  </url>`,
    );
  }

  if (page === 1) urlBlocks.push(...(await blocsEpingles()));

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
