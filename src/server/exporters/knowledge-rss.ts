/**
 * KB-8 — Exporter RSS 2.0 + JSON Feed cross-type pour le hub /ressources/.
 * Pattern aligné sur /blog/feed.xml, /cas-concrets/feed.xml, /faq/feed.xml existant.
 */

import { prisma } from "@/lib/prisma";
import type { KbType, Locale } from "../../../prisma/generated/client";
import { KB_TYPES_SANS_PAGE_OUVERTE, buildKbPublicUrl } from "@/content/knowledge/routes";
import { KB_TYPES_COUVERTS_PAR_LEUR_PLAN } from "./knowledge-sitemap";

export interface FeedItem {
  readonly entryId: string;
  readonly type: KbType;
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string | null;
  readonly url: string;
  readonly publishedAt: Date | null;
  readonly updatedAt: Date;
}

/**
 * Liste les entries publiques pour les flux RSS/JSON, filtré optionnellement par type.
 * Retourne format unifié `FeedItem`.
 *
 * Tolérance bootstrap (2026-05-14) : si la table `knowledge_entries` n'existe pas
 * encore en DB (premier deploy après le merge KB, migration appliquée par
 * `prisma migrate deploy` à l'entrypoint = APRÈS le build SSG), retourne `[]`.
 * Sans ce guard, le SSG des routes `/[locale]/ressources` (page + feeds RSS/JSON)
 * fail avec P2021 et bloque tout le déploiement (chicken-and-egg : la migration
 * tourne au boot du container mais on n'arrive jamais à booter si le build fail).
 * Au premier boot réussi, la migration crée la table ; l'ISR `revalidate=3600`
 * de la page hub repeuplera dans l'heure, ou plus tôt via revalidatePath.
 *
 * Seules les fiches dont la page est ouverte sont listées (même prédicat que
 * `publicEntryFilter` : publiées, datées dans le passé). `syndication` (flux RSS
 * et JSON) écarte en plus les types dont la page applique sa propre règle
 * d'indexation (blog, FAQ, glossaire), comme le plan du site de la base.
 */
export async function listPublicEntriesForFeed(
  locale: Locale,
  type?: KbType,
  options: { readonly syndication?: boolean } = {},
): Promise<readonly FeedItem[]> {
  // Build-time short-circuit : si DATABASE_URL pointe vers le stub GH Actions
  // (`stub.invalid`), on ne tente même pas la connexion. Évite ~45s de
  // retries Prisma × N pages SSG. La page se rend avec 0 entries, l'ISR
  // revalidate=3600 repopulera dès que la DB sera up au runtime.
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    return [];
  }
  const now = new Date();
  try {
    const entries = await prisma.knowledgeEntry.findMany({
      where: {
        audience: "public",
        // P0 audit KB 2026-05-29 — anti-fuite : confidentialité publique +
        // pas de futur-daté + embargo respecté (alignement public-fetch.ts).
        confidentiality: "public",
        status: "published",
        publishedAt: { lte: now },
        deletedAt: null,
        AND: [
          ...(type ? [{ type }] : []),
          {
            type: {
              notIn: [
                ...KB_TYPES_SANS_PAGE_OUVERTE,
                ...(options.syndication ? KB_TYPES_COUVERTS_PAR_LEUR_PLAN : []),
              ],
            },
          },
          { OR: [{ embargoUntil: null }, { embargoUntil: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      include: { translations: { where: { locale } } },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: 50,
    });

    // Filet : le `where` les écarte déjà.
    const fermes: readonly string[] = [
      ...KB_TYPES_SANS_PAGE_OUVERTE,
      ...(options.syndication ? KB_TYPES_COUVERTS_PAR_LEUR_PLAN : []),
    ];
    return entries
      .filter((e) => !fermes.includes(String(e.type)))
      .map((e): FeedItem | null => {
        const t = e.translations[0];
        if (!t) return null;
        const url = buildKbPublicUrl(e.type, locale, t.slug);
        if (!url) return null;
        return {
          entryId: e.id,
          type: e.type,
          slug: t.slug,
          title: t.title,
          excerpt: t.excerpt,
          url,
          publishedAt: e.publishedAt,
          updatedAt: t.updatedAt,
        };
      })
      .filter((it): it is FeedItem => it !== null);
  } catch (err) {
    // P2021 = table missing (bootstrap). P1001/P1012 = DB unreachable (GH
    // Actions build avec stub DATABASE_URL, ou DB down au runtime).
    // ECONNREFUSED + getaddrinfo ENOTFOUND = host inaccessible. Tous gérés
    // par fallback gracieux à `[]` : la page se rend avec 0 entries plutôt
    // que de bloquer tout le SSG. ISR revalidate=3600 repopulera quand la
    // DB sera up.
    const code =
      err instanceof Error && "code" in err ? ((err as { code: string }).code ?? "") : "";
    if (
      code === "P2021" ||
      code === "P1001" ||
      code === "P1012" ||
      code === "ECONNREFUSED" ||
      code === "ENOTFOUND"
    ) {
      console.warn(`[KB] DB unavailable (${code}) — returning empty feed`);
      return [];
    }
    throw err;
  }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Construit le RSS 2.0 XML pour une liste d'entries.
 */
export function buildRssXml(opts: {
  items: readonly FeedItem[];
  locale: Locale;
  channelTitle: string;
  channelDescription: string;
  channelLink: string;
  selfLink: string;
}): string {
  const itemsXml = opts.items
    .map((it) => {
      const fullLink = it.url.startsWith("http")
        ? it.url
        : `${opts.channelLink.replace(/\/[^/]*$/, "")}${it.url}`;
      const pub = it.publishedAt ?? it.updatedAt;
      return `    <item>
      <title>${escapeXml(it.title)}</title>
      <link>${fullLink}</link>
      <guid isPermaLink="true">${fullLink}</guid>
      <description>${escapeXml(it.excerpt ?? "")}</description>
      <pubDate>${pub.toUTCString()}</pubDate>
      <category>${escapeXml(it.type)}</category>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(opts.channelTitle)}</title>
    <link>${opts.channelLink}</link>
    <description>${escapeXml(opts.channelDescription)}</description>
    <language>${opts.locale === "fr" ? "fr-FR" : "en-US"}</language>
    <atom:link href="${opts.selfLink}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`;
}

/**
 * Construit le JSON Feed (https://www.jsonfeed.org/version/1.1/) pour une liste d'entries.
 */
export function buildJsonFeed(opts: {
  items: readonly FeedItem[];
  locale: Locale;
  title: string;
  description: string;
  homeUrl: string;
  feedUrl: string;
}): object {
  return {
    version: "https://jsonfeed.org/version/1.1",
    title: opts.title,
    description: opts.description,
    home_page_url: opts.homeUrl,
    feed_url: opts.feedUrl,
    language: opts.locale === "fr" ? "fr-FR" : "en-US",
    items: opts.items.map((it) => {
      // KB-8 fix : JSON Feed 1.1 exige URLs absolues (id + url).
      // it.url est relatif `/blog/slug`, on construit `<homeUrl>/<locale>/<path>`.
      // homeUrl est de la forme `https://axion-ia.com/fr/ressources`, on extrait
      // le préfixe locale + domain.
      const homeOrigin = opts.homeUrl.replace(/\/[^/]*$/, ""); // → `https://axion-ia.com/fr`
      const fullUrl = it.url.startsWith("http") ? it.url : `${homeOrigin}${it.url}`;
      return {
        id: fullUrl,
        url: fullUrl,
        title: it.title,
        summary: it.excerpt ?? "",
        content_text: it.excerpt ?? "",
        date_published: (it.publishedAt ?? it.updatedAt).toISOString(),
        date_modified: it.updatedAt.toISOString(),
        tags: [it.type],
      };
    }),
  };
}
