/**
 * P1-17 (audit re-run 2026-05-15 AGENT 3) — Route Handler markdown brut.
 *
 * Sert le contenu d'un article factory en `text/markdown; charset=utf-8`
 * pour ingestion directe par Cursor / Claude Code / Perplexity Spaces /
 * ChatGPT plugins. Évite que les LLM doivent parser le HTML (coût
 * d'ingestion +30-50 % vs markdown brut + perte d'information structurée).
 *
 * URL canonique : `/api/markdown/{type}/{slug}`
 *   - type : "blog" | "actualites" | "guides" | "cas-concrets" | "centre-aide"
 *            | "faq" | "glossaire" | "connaissances"
 *   - slug : slug FR canonique
 *
 * Découvrabilité : les pages HTML correspondantes émettent un
 * `<link rel="alternate" type="text/markdown" href="/api/markdown/...">`
 * pour que les LLM crawlers découvrent automatiquement le format MD.
 *
 * Output format :
 *   ```
 *   # <title>
 *
 *   > <excerpt or TL;DR>
 *
 *   <body markdown>
 *
 *   ---
 *
 *   Source : https://axion-ia.com/<locale>/<segment>/<slug>
 *   Last modified : <ISO 8601>
 *   ```
 *
 * Si `bodyText` est présent (Sprint 24 / C4 — Tiptap text plain rendu côté
 * worker), on l'utilise tel quel. Sinon, on prend `body` HTML brut (les
 * LLM tolèrent du HTML mais markdown brut reste préféré V2).
 *
 * Cache : public 1h fresh + 24h SWR + 7j stale-if-error (idem feeds RSS).
 * Sitemap : non listé (sert d'alternate format, pas de URL canonique).
 */

import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { collapsePriceProseDuplicates, resolvePriceTokens } from "@/content/pricing-tokens";
import { SITE_URL, SITE_EDITORIAL_DATE } from "@/lib/seo";
import { reponseConditionnelle } from "@/lib/http/lecture-conditionnelle";
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import { neutraliserSelonInterrupteur } from "@/components/qualiopi/affirmations-en-base";

interface RouteParams {
  params: Promise<{ type: string; slug: string }>;
}

// 🔴 AUDIT GEO/AEO 2026-08-15 (GEO-038) — `glossaire` AJOUTÉ.
// `/glossaire/[slug]` émet un `<link rel="alternate" type="text/markdown">`
// vers `/api/markdown/glossaire/<slug>` depuis sa création, et ce type n'a
// jamais été enregistré ici : les 60 fiches annonçaient aux crawlers LLM une
// ressource qui répondait 404. Même mode d'échec — et même correctif — que la
// branche `faq` du 2026-08-10 : on lit la MÊME source que la page.
const ALLOWED_TYPES = new Set([
  "blog",
  "actualites",
  "guides",
  "cas-concrets",
  "centre-aide",
  "faq",
  "glossaire",
  "connaissances",
]);

interface MarkdownContent {
  readonly title: string;
  readonly excerpt: string | null;
  readonly body: string;
  readonly updatedAt: Date;
  readonly canonicalSegment: string;
  /** H3 : la page HTML est indexable. Sinon aucune version Markdown (404), jamais un 200. */
  readonly indexable: boolean;
}

/**
 * Stripe HTML tags pour produire un markdown best-effort. V1 garde du HTML
 * inline (les LLM le tolèrent). V2 utilisera `bodyJson` Tiptap rendu en
 * markdown via un helper dédié (Turndown ou remark-rehype-stringify).
 */
function htmlToMarkdownLite(html: string): string {
  return html
    .replace(/<h1[^>]*>(.*?)<\/h1>/gis, "\n# $1\n")
    .replace(/<h2[^>]*>(.*?)<\/h2>/gis, "\n## $1\n")
    .replace(/<h3[^>]*>(.*?)<\/h3>/gis, "\n### $1\n")
    .replace(/<h4[^>]*>(.*?)<\/h4>/gis, "\n#### $1\n")
    .replace(/<strong[^>]*>(.*?)<\/strong>/gis, "**$1**")
    .replace(/<b>(.*?)<\/b>/gis, "**$1**")
    .replace(/<em[^>]*>(.*?)<\/em>/gis, "*$1*")
    .replace(/<i>(.*?)<\/i>/gis, "*$1*")
    .replace(/<a[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gis, "[$2]($1)")
    .replace(/<li[^>]*>(.*?)<\/li>/gis, "- $1\n")
    .replace(/<\/?(ul|ol)[^>]*>/gi, "\n")
    .replace(/<p[^>]*>(.*?)<\/p>/gis, "\n$1\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "") // Strip remaining tags
    .replace(/\n{3,}/g, "\n\n") // Collapse triple newlines
    .trim();
}

async function loadContent(type: string, slug: string): Promise<MarkdownContent | null> {
  // Blog et actualites partagent le modèle Article (isNews flag).
  if (type === "blog" || type === "actualites") {
    const isNews = type === "actualites";
    const translation = await prisma.articleTranslation.findFirst({
      where: {
        locale: "fr",
        slug,
        article: { isNews, status: "published" },
      },
      include: { article: true },
    });
    if (!translation) return null;
    return {
      title: translation.title,
      excerpt: translation.excerpt,
      body: translation.bodyText ?? translation.body,
      updatedAt: translation.updatedAt,
      canonicalSegment: type,
      indexable: paliersIndexable(translation.article.indexationTier),
    };
  }

  // Refonte 2026-06-22 — les guides partagent le modèle Article/ArticleTranslation
  // (comme blog), discriminés par le préfixe slug `guide-` (et isNews=false).
  // Parité MD avec /blog et /actualites pour l'ingestion LLM.
  if (type === "guides") {
    const translation = await prisma.articleTranslation.findFirst({
      where: {
        locale: "fr",
        slug,
        article: { isNews: false, status: "published" },
      },
      include: { article: true },
    });
    if (!translation) return null;
    return {
      title: translation.title,
      excerpt: translation.excerpt,
      body: translation.bodyText ?? translation.body,
      updatedAt: translation.updatedAt,
      canonicalSegment: "guides",
      indexable: paliersIndexable(translation.article.indexationTier),
    };
  }

  if (type === "cas-concrets") {
    // Cas concrets éteints (2026-11-08) : cas inventés, 404.
    if (!CAS_CONCRETS_AFFICHES) return null;
    // 🔴 CORRIGÉ 2026-08-15 (GEO-039) — cette branche lisait
    // `CaseStudyTranslation.bodyText ?? .body`. Ces deux colonnes N'EXISTENT PAS
    // sur ce modèle (cf. `schema.prisma` : `problem` / `solution` +
    // `problemText` / `solutionText`), et le double `as unknown as` masquait
    // l'erreur au typecheck. Résultat mesuré en prod : 200 `text/markdown` avec
    // un corps réduit au titre et au pied de page — un moteur de réponse en
    // conclut que la fiche n'a rien à dire, ce qui est PIRE qu'un 404.
    //
    // On lit désormais la MÊME source que `/cas-concrets/[slug]`, à savoir le
    // SSOT fichier `@/content/case-studies` (la page ne consulte pas la DB).
    const { getCaseStudy } = await import("@/content/case-studies");
    const cs = getCaseStudy(slug);
    if (!cs) return null;
    const copy = cs.fr;
    const body = [
      `<h2>Contexte</h2><p>${copy.context}</p>`,
      `<h2>Problème</h2><p>${copy.problem}</p>`,
      `<h2>Solution</h2><p>${copy.solution}</p>`,
      `<h2>Résultat</h2><p>${copy.result}</p>`,
      `<blockquote>${copy.testimonialQuote} — ${copy.testimonialAuthor}, ${copy.testimonialRole}</blockquote>`,
    ].join("\n");
    return {
      title: copy.title,
      excerpt: copy.excerpt,
      body,
      updatedAt: new Date(cs.datePublished ?? SITE_EDITORIAL_DATE),
      canonicalSegment: "cas-concrets",
      indexable: true,
    };
  }

  if (type === "centre-aide") {
    // 🔴 CORRIGÉ 2026-08-15 (GEO-038) — cette branche interrogeait directement
    // `prisma.helpArticleTranslation`, alors que `/centre-aide/[slug]` lit via
    // `getHelpArticleBySlug()`, dont le drapeau `HELP_BACKEND_UNIFIED` est OFF
    // par défaut : la page sert le SSOT `HELP_ARTICLES` et la route ne trouvait
    // RIEN en base → 404 sur une ressource annoncée en `<link rel="alternate">`.
    // Même mode d'échec que la branche `faq` (corrigée le 2026-08-10).
    // ⚠️ Le drapeau reste volontairement INCHANGÉ : le reader le gère seul, et
    // l'activer serait un tout autre chantier.
    const { getHelpArticleBySlug } = await import("@/lib/help-articles/reader");
    const article = await getHelpArticleBySlug(slug, "fr");
    if (!article) return null;
    return {
      title: article.fr.title,
      excerpt: article.fr.excerpt || null,
      body: article.fr.body,
      // Le reader unifié ne remonte pas de date (le SSOT fichier n'en porte
      // pas) : on annonce la date éditoriale du site, celle-là même que la page
      // publique déclare dans son JSON-LD `Article`.
      updatedAt: new Date(SITE_EDITORIAL_DATE),
      canonicalSegment: "centre-aide",
      indexable: true,
    };
  }

  if (type === "glossaire") {
    // GEO-038 — même source que `/glossaire/[slug]` : le SSOT fichier
    // `glossary-extension` (aucun appel DB, donc insensible au stub de build).
    const { getGlossaryTermBySlug, GLOSSARY_UPDATED_ISO, isGlossaryTermIndexable } =
      await import("@/content/glossary-extension");
    const term = getGlossaryTermBySlug(slug);
    if (!term) return null;
    const alias =
      term.aliases.length > 0 ? `<p>Aussi appelé : ${term.aliases.join(", ")}.</p>` : "";
    return {
      title: term.term,
      excerpt: null,
      body: [
        `<p>${term.definition}</p>`,
        `<h2>Comment ça marche</h2>`,
        `<p>${term.fonctionnement}</p>`,
        `<h2>Exemple dans une PME</h2>`,
        `<p>${term.exemple}</p>`,
        `<h2>Erreur fréquente ou limite</h2>`,
        `<p>${term.limite}</p>`,
        alias,
      ]
        .filter(Boolean)
        .join("\n"),
      updatedAt: new Date(GLOSSARY_UPDATED_ISO),
      canonicalSegment: "glossaire",
      indexable: isGlossaryTermIndexable(slug),
    };
  }

  if (type === "connaissances") {
    // GEO V2-18 — base de connaissances : même lecteur que
    // `/connaissances/[slug]` (triple filtre public : publiée, audience et
    // confidentialité publiques, embargo respecté). Un brouillon ou une fiche
    // interne répond donc 404, jamais du Markdown. Aucun accès base au build :
    // la route est dynamique (lecture à la requête). Stub de build → vide → 404 ;
    // panne de base → le lecteur lève → `catch` ci-dessous → 503.
    const { fetchPublicKbBySlug } = await import("@/lib/knowledge/public-fetch");
    const { sanitizeTiptapHtml } = await import("@/lib/knowledge/tiptap-sanitize");
    const entry = await fetchPublicKbBySlug(slug);
    if (!entry) return null;
    return {
      title: entry.title,
      excerpt: entry.excerpt,
      body: sanitizeTiptapHtml(entry.body),
      updatedAt: entry.updatedAt,
      canonicalSegment: "connaissances",
      indexable: true,
    };
  }

  if (type === "faq") {
    // 🔴 CORRIGÉ 2026-08-10 — cette branche n'interrogeait que la table Prisma
    // `FAQ` (corpus Track B, généré). Or les fiches publiques sont servies par
    // `listFaqs()`, qui MERGE le corpus éditorial `FAQ_GLOBAL` (88 entrées
    // codées en dur) avec la base. Résultat : chaque fiche éditoriale annonçait
    // aux crawlers LLM, via `<link rel="alternate" type="text/markdown">`, une
    // ressource qui répondait 404. Vérifié en production sur 5 slugs indexés —
    // 404 sur tous, alors que `/api/markdown/blog/*` répondait 200.
    //
    // On lit désormais la MÊME source que la page. La table Prisma reste
    // interrogée en second pour récupérer un `updatedAt` réel quand la Q/R en
    // a un ; sinon on retombe sur la date de révision éditoriale.
    const { getFaqBySlug, isFaqItemIndexable } = await import("@/lib/knowledge/readers");
    const { LectureBaseIndisponibleError } = await import("@/lib/knowledge/lecture-indisponible");
    const entry = await getFaqBySlug(slug);
    if (!entry) return null;

    // Panne ≠ absent, comme `getFaqBySlug` : la lecture de la date ne se
    // dégrade pas en date de repli, elle lève l'erreur typée (503 non caché).
    let dbRow: { updatedAt: Date } | null;
    try {
      dbRow = await prisma.fAQ.findFirst({ where: { slug }, select: { updatedAt: true } });
    } catch (err) {
      console.error("[faq] lecture indisponible", slug, err);
      throw new LectureBaseIndisponibleError("faq", err);
    }
    return {
      title: entry.questionFr,
      excerpt: null,
      body: entry.answerFr,
      updatedAt: dbRow?.updatedAt ?? new Date(entry.reviewedAt ?? FAQ_MARKDOWN_FALLBACK_DATE),
      canonicalSegment: "faq",
      indexable: isFaqItemIndexable(entry),
    };
  }

  return null;
}

/**
 * Repli de date pour les fiches FAQ éditoriales sans `updatedAt` en base.
 * Aligné sur `FAQ_LAST_REVIEWED` de `src/app/[locale]/faq/[slug]/page.tsx`,
 * pour que le markdown servi aux LLM et la page publique annoncent la même
 * date de révision.
 */
const FAQ_MARKDOWN_FALLBACK_DATE = "2026-06-01";

function buildMarkdown(content: MarkdownContent, slug: string, type: string): string {
  // ⚠️ AUDIT 2026-07-21 — cette route sert `bodyText` (Tiptap plain), qui n'est
  // résolu NULLE PART, contrairement au `body` HTML rendu par la page publique.
  // Mesuré en prod : 50 articles publiés exposaient `{{price:…}}` en clair aux
  // consommateurs LLM de cette API. On résout ici, seul point de passage commun
  // aux 5 types (blog / actualites / guides / kb / faq), plutôt qu'en base — les
  // prix restent ainsi dynamiques (cf. `shared/faq-items.ts` pour le même motif).
  const render = (s: string) => collapsePriceProseDuplicates(resolvePriceTokens(s, "fr"));
  const bodyMd = htmlToMarkdownLite(render(content.body));
  const canonicalUrl = `${SITE_URL}/fr/${content.canonicalSegment}/${slug}`;
  const lastMod = content.updatedAt.toISOString();
  const tldrLine = content.excerpt ? `> ${render(content.excerpt).trim()}\n\n` : "";
  return `# ${content.title}

${tldrLine}${bodyMd}

---

Source: ${canonicalUrl}
Last modified: ${lastMod}
Format: text/markdown (alternate). Canonical HTML at the Source URL above.
Type: ${type}
Provider: Axion-IA (France, EU)
`;
}

export async function GET(req: NextRequest, ctx: RouteParams): Promise<Response> {
  const { type, slug } = await ctx.params;

  if (!ALLOWED_TYPES.has(type)) {
    return new Response(`Unknown content type: ${type}`, {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  try {
    // Audit Qualiopi du 16/10/2026 — même réécriture que les pages publiques
    // (articles et FAQ EN BASE), selon l'interrupteur : cf. `affirmations-en-base.ts`.
    const content = neutraliserSelonInterrupteur(await loadContent(type, slug));
    // H3 : une page noindex n'a pas de version Markdown (404, pas de 200 même noindex).
    if (!content || !content.indexable) {
      return new Response(`Not found: /${type}/${slug}`, {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    const body = buildMarkdown(content, slug, type);
    // H6 : ETag (empreinte du corps servi) → 304 pour Googlebot et pour la revalidation de
    // Cloudflare. Last-Modified est publié mais NON honoré seul : `updatedAt` retombe parfois sur
    // une date éditoriale de repli, et le corps dépend de prix résolus à la volée.
    return reponseConditionnelle(req, body, {
      modifieeLe: content.updatedAt,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control":
          "public, max-age=3600, stale-while-revalidate=86400, stale-if-error=604800",
        "X-Content-Type-Options": "nosniff",
        // GEO V2-18 — la version Markdown est un format alternatif, jamais une
        // page à indexer : le canonical pointe vers la page HTML, et l'indexation
        // de la ressource Markdown elle-même est refusée (tous types).
        Link: `<${SITE_URL}/fr/${content.canonicalSegment}/${slug}>; rel="canonical"`,
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (err) {
    // Fail-soft : DB indispo / P2021 table absente → 503 propre (CF servira
    // stale-if-error si déjà cached).
    console.error("[markdown-route]", err);
    return new Response("Markdown service temporarily unavailable", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": "120",
      },
    });
  }
}
