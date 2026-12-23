// RSS 2.0 feed for the blog (per locale). Crawlers : Bing Copilot,
// Perplexity, NewsBlur, Inoreader. Validated by https://validator.w3.org/feed.
//
// DB-driven (audit indexation GSC 2026-07-31) — le feed mappait `BLOG_POSTS`,
// vidé le 2026-07-03 (blog 100 % DB depuis, cf. `src/content/blog/index.ts`) :
// le flux servait un `<channel>` SANS AUCUN `<item>` en permanence — signal
// « site mort » pour les crawlers AEO pourtant Allow dans robots.txt. Réécrit
// sur le pattern de `actualites/feed.xml/route.ts` : lecture DB au runtime
// (articles publiés tier-1, hors news), fail-soft, cache CDN. `runtime="edge"`
// retiré : Prisma exige Node.
//
// Sémantique RSS standard : les N derniers articles, SANS fenêtre de fraîcheur
// (un lecteur RSS déduplique par <guid> ; un flux vide entre deux publications
// serait pire qu'un flux stable).

import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { reponseConditionnelle } from "@/lib/http/lecture-conditionnelle";
import { AUTEUR_ARTICLE } from "@/lib/blog/auteur-article";
import { prisma } from "@/lib/prisma";
import { routing, type Locale } from "@/i18n/routing";
import { hasLocale } from "next-intl";
import { SITE_URL } from "@/lib/seo";
import {
  ARTICLE_PLAN_BLOG_WHERE,
  articleEstAuPlanBlog,
  segmentArticleAuPlan,
} from "@/lib/seo/indexabilite-plan";
import { slugsCasNonConformes } from "@/server/content-gen/quality/controle-cas-io";

export const dynamic = "force-dynamic";
export const revalidate = 300;

const BLOG_FEED_MAX_ITEMS = 30;
// Marge de lecture : les articles écartés après coup (slug non routable, étude de cas masquée)
// ne doivent pas raccourcir le flux sous 30 éléments.
const BLOG_FEED_LECTURE = 60;

interface RouteContext {
  params: Promise<{ locale: string }>;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface BlogRow {
  publishedAt: Date | null;
  templateVariant: string | null;
  author: { name: string } | null;
  translations: Array<{ slug: string; title: string; excerpt: string | null }>;
}

async function fetchBlogRows(locale: Locale): Promise<BlogRow[]> {
  // Build-time short-circuit (stub.invalid GH Actions runner).
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  try {
    return await prisma.article.findMany({
      // Mêmes filtres que `sitemap-blog.xml` (règle unique page ↔ plan) : un article hors plan
      // (noindex, sous le plancher de note) n'est pas annoncé aux lecteurs RSS.
      where: ARTICLE_PLAN_BLOG_WHERE,
      orderBy: { publishedAt: "desc" },
      take: BLOG_FEED_LECTURE,
      select: {
        publishedAt: true,
        templateVariant: true,
        author: { select: { name: true } },
        translations: {
          where: { locale },
          select: { slug: true, title: true, excerpt: true },
          take: 1,
        },
      },
    });
  } catch {
    // P2021 table absente bootstrap → fail-soft XML vide
    return [];
  }
}

export async function GET(req: Request, { params }: RouteContext) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return new Response("Unknown locale", { status: 404 });
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  const lues = await fetchBlogRows(loc);
  const casMasques = await slugsCasNonConformes();
  const rows = lues
    .filter((r) => {
      const slug = r.translations[0]?.slug;
      return Boolean(slug) && articleEstAuPlanBlog(slug!, casMasques);
    })
    .slice(0, BLOG_FEED_MAX_ITEMS);
  const newestDate = rows.find((r) => r.publishedAt)?.publishedAt ?? new Date();

  const items = rows
    .map((row) => {
      const t = row.translations[0];
      if (!t || !t.slug || !row.publishedAt) return null;
      // Les guides sont canoniques sous /guides/[slug] — la page /blog/guide-… 308-redirige.
      // Même routage que le plan du site (`segmentArticleAuPlan`).
      const segment = segmentArticleAuPlan(t.slug, row.templateVariant);
      const link = `${SITE_URL}/${locale}/${segment}/${t.slug}`;
      const creator = AUTEUR_ARTICLE.nom;
      return `    <item>
      <title>${escapeXml(t.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${row.publishedAt.toUTCString()}</pubDate>
      <dc:creator>${escapeXml(creator)}</dc:creator>
      <description>${escapeXml(sansDocumentsInternes(t.excerpt ?? ""))}</description>
    </item>`;
    })
    .filter((s): s is string => s !== null)
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Axion-IA.com · Blog ${locale.toUpperCase()}</title>
    <link>${SITE_URL}/${locale}/blog</link>
    <description>${isFr ? "Méthodologie, cas d'usage et stratégie IA pour entreprises." : "Methodology, use cases and AI strategy for businesses."}</description>
    <language>${locale === "fr" ? "fr-FR" : "en-US"}</language>
    <lastBuildDate>${newestDate.toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_URL}/${locale}/blog/feed.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`;

  // H6 : ETag (empreinte du flux servi) → 304 sur lecture conditionnelle.
  return reponseConditionnelle(req, xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=900, stale-while-revalidate=86400, stale-if-error=604800",
    },
  });
}
