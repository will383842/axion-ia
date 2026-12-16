// Flux RSS 2.0 des avis clients publiés (syndication + découverte IA/agrégateurs).
// DB-driven → force-dynamic (jamais figé sur le build stub).

import { reponseConditionnelle } from "@/lib/http/lecture-conditionnelle";
import { datePublicationAffichee } from "@/lib/reviews/dates";
import { routing } from "@/i18n/routing";
import { hasLocale } from "next-intl";
import { SITE_URL } from "@/lib/seo";
import { getPublishedReviews } from "@/server/reviews/queries";
import { reviewAuthorName } from "@/lib/reviews/display";
import { avisPublies } from "@/server/reviews/presence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface RouteContext {
  params: Promise<{ locale: string }>;
}

export async function GET(req: Request, { params }: RouteContext): Promise<Response> {
  // Règle automatique (src/content/preuves-sociales.ts) : pas de flux sans avis publié.
  if (!(await avisPublies())) return new Response("Not found", { status: 404 });
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return new Response("Unknown locale", { status: 404 });
  }

  let reviews: Awaited<ReturnType<typeof getPublishedReviews>>["items"] = [];
  try {
    reviews = (await getPublishedReviews({ pageSize: 48, sort: "recent" })).items;
  } catch (e) {
    // Fail-soft (parité avec sitemap-avis) : un hoquet DB ne doit pas 500 le flux.
    console.error("[avis feed] échec lecture DB:", e);
  }

  const items = reviews
    .map((r) => {
      const author = reviewAuthorName(r);
      const link = `${SITE_URL}/${locale}/avis/${r.slug}`;
      const title = r.title ? `${r.title} — ${author}` : `Avis de ${author} (${r.rating}/5)`;
      const date = datePublicationAffichee(r).toUTCString();
      return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${date}</pubDate>
      <description>${escapeXml(`${r.rating}/5 — ${r.comment.slice(0, 300)}`)}</description>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Avis clients Axion-IA.com</title>
    <link>${SITE_URL}/${locale}/avis</link>
    <description>Retours d'expérience clients sur les services IA d'Axion-IA.com.</description>
    <language>${locale}</language>
${items}
  </channel>
</rss>`;

  // H6 : ETag (empreinte du flux servi) → 304 sur lecture conditionnelle.
  return reponseConditionnelle(req, xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
