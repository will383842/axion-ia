/**
 * Route publique NewsArticle (Pipeline 2 RSS — § 28 master prompt v1.7).
 *
 * - FR uniquement (doctrine v1.2 — contenus content-gen). Locale !== "fr" → 404.
 * - Source : table Prisma `Article` filtrée `isNews=true` + slug match via
 *   `ArticleTranslation` (locale=fr, slug). Pas de fallback FS (DB-driven dès V1).
 * - ISR Next 16 : `revalidate = 3600` (régénération horaire — news fraîches).
 * - JSON-LD : `buildNewsArticleJsonLd` (Schema.org NewsArticle + dateline +
 *   isBasedOn source RSS).
 * - Anti-doorway HCU : meta robots dérivé de `Article.indexationTier` (tier-1
 *   index, tier-2/3 noindex).
 * - Pass B fix P0-2 (2026-05-14) : `content-publish-worker.ts:184` construit
 *   l'URL `/fr/actualites/<slug>` et appelle `revalidatePath` dessus → cette
 *   route rend l'article publié accessible publiquement (avant fix la route
 *   n'existait pas → 404 + IndexNow ping mort).
 */

import { champsImageJsonLd } from "@/lib/images/image-json-ld";
import { franciserAlts } from "@/server/content-gen/blog/transformations";
import { altFrOuNull } from "@/lib/image-alt-fr";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect } from "next/navigation";
import Image from "next/image";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { AnswerCard } from "@/components/marketing/AnswerCard";
import { AuthorByline } from "@/components/knowledge/public/AuthorByline";
import { AiContentDisclaimer } from "@/components/marketing/AiContentDisclaimer";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";
import { founderUrl } from "@/lib/brand";
import { buildProductMetadata, ensureArticleMetaDescription, SITE_URL } from "@/lib/seo";
import { resoudreImagePartageArticle } from "@/lib/seo/og-image-article";
import {
  altIllustrationParCategorie,
  imagesJsonLdIllustration,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import { buildNewsArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { auteurArticleJsonLd } from "@/lib/blog/auteur-article";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { SuggestedContent } from "@/components/suggested/SuggestedContent";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { loadPeopleAlsoAsk, loadAdjacentArticlesByType } from "@/server/content-gen/blog/loader";
import { ArticlePeopleAlsoAsk } from "@/components/content-gen/ArticlePeopleAlsoAsk";
import { ArticlePrevNext } from "@/components/content-gen/ArticlePrevNext";
import { ArticleNewsletterInline } from "@/components/content-gen/ArticleNewsletterInline";
import { findArticleTombstone } from "@/server/content-gen/tombstone";
import { Tombstone } from "@/components/content-gen/Tombstone";
import { decoderSlugUrl } from "@/lib/slug";
import { findArticleSlugRedirect } from "@/server/content-gen/slug-history";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { parseFaqItems } from "@/server/content-gen/shared/faq-items";
import { ArticleFaq } from "@/components/content-gen/ArticleFaq";
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import { LiensCommerciaux } from "@/components/sections/LiensCommerciaux";
import {
  compterMotsTexte,
  texteDuCorps,
  unSeulBlocSources,
} from "@/server/content-gen/shared/sources-et-chapo";
import { ArticleSources, aDesSourcesAffichables } from "@/components/content-gen/ArticleSources";
import { ArticleKeyTakeaway } from "@/components/content-gen/ArticleKeyTakeaway";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { ArticleTOC, type TocItem } from "@/components/seo/ArticleTOC";
import { buildToc } from "@/lib/knowledge/article-enrich";
import { ArticleShareBar } from "@/components/content-gen/ArticleShareBar";
import { ArticleTransparencyBlock } from "@/components/content-gen/ArticleTransparencyBlock";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { photoMontrable, sansPhotoCachee } from "@/lib/galerie/photo-article-cachee";

// ISR pure : revalidate toutes les heures + on-demand generation au premier
// hit pour les nouveaux slugs. Ni `force-static` (incompatible avec dynamic
// params sans generateStaticParams → 404 post-deploy) ni `force-dynamic`
// (annule silencieusement `revalidate` → SSR pur, perte cache CDN + ISR).
// `dynamicParams = true` est le défaut Next 16 ; explicité pour clarté.
export const revalidate = 3600;
export const dynamicParams = true;

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

/**
 * Dérive le texte TL;DR (Canonical Answer pattern AEO/GEO 2026 § 3.5).
 * Priorité : `excerpt` (champ Prisma curé éditorialement) → fallback 2
 * premières phrases du body. Retourne `null` si rien d'exploitable
 * (AnswerCard alors omise).
 */
function deriveTldr(excerpt: string | null | undefined, body: string): string | null {
  const trimmed = (excerpt ?? "").trim();
  if (trimmed.length > 0) return trimmed;
  const sentences = texteDuCorps(body)
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-ZÀÉÈÔÎÊ])/)
    .filter((s) => s.length > 0)
    .slice(0, 2)
    .join(" ");
  return sentences.length > 0 ? sentences : null;
}

// Découpe heuristique du titre en `lead` + `em` (em = portion serif italique
// terracotta), identique à /blog/[slug] (parité template). Règle :
// 1. Si le titre contient « : », on coupe au séparateur (la partie après devient
//    l'em). 2. Sinon on italicise les 2 derniers mots (titre 4+ mots) sinon le
//    dernier mot.
function splitTitleEm(title: string): { lead: string; em: string } {
  const colonFr = title.indexOf(" : ");
  if (colonFr > 0) {
    return { lead: title.slice(0, colonFr + 1), em: title.slice(colonFr + 3) };
  }
  const colonEn = title.indexOf(": ");
  if (colonEn > 0) {
    return { lead: title.slice(0, colonEn + 1), em: title.slice(colonEn + 2) };
  }
  const words = title.trim().split(/\s+/);
  if (words.length <= 2) return { lead: "", em: title };
  const emCount = words.length >= 4 ? 2 : 1;
  return {
    lead: words.slice(0, words.length - emCount).join(" "),
    em: words.slice(words.length - emCount).join(" "),
  };
}

/**
 * Description unique de la page (balise meta ET JSON-LD, même calcul) : plancher
 * des articles, `""` traité comme absent (`??` laissait passer une chaîne vide),
 * titre en dernier recours.
 */
function descriptionActualite(t: {
  metaDescription: string | null;
  excerpt: string | null;
  title: string;
}): string {
  const brute = t.metaDescription?.trim() || t.excerpt?.trim() || "";
  return ensureArticleMetaDescription(brute, { excerpt: t.excerpt }) || t.title;
}

async function loadNewsArticle(slug: string) {
  const translation = await prisma.articleTranslation.findFirst({
    where: {
      locale: "fr",
      slug,
      article: {
        isNews: true,
        status: "published",
      },
    },
    include: {
      article: {
        include: { author: true, category: true },
      },
    },
  });
  if (!translation) return translation;
  // Toutes les sorties publiques de la brève (corps, chapô, description, TL;DR, point clé) :
  // aucune mention d'un document interne. La FAQ passe par `parseFaqItems`.
  const net = (v: string | null): string | null => (v ? sansDocumentsInternes(v) : v);
  return {
    ...translation,
    // Une image cachée de la banque n'est jamais rendue (page, partage, données structurées).
    ogImage: photoMontrable(translation.ogImage),
    body: sansDocumentsInternes(translation.body),
    bodyText: net(translation.bodyText),
    excerpt: net(translation.excerpt),
    metaDescription: net(translation.metaDescription),
    article: {
      ...sansPhotoCachee(translation.article),
      keyTakeaway: net(translation.article.keyTakeaway),
      expertQuoteText: net(translation.article.expertQuoteText),
    },
  };
}

/**
 * P1-18 (audit re-run 2026-05-15 AGENT 3) — charge les ContentCitation
 * persistées pour un article + leur ExternalReference associée.
 *
 * Query séparée (pas via Article.include) car le model Article n'expose
 * pas la relation inverse `citations` côté Prisma. ContentCitation a
 * `articleId` nullable + relation `externalReference`. Skippe les
 * références mortes (`isAlive=false`) signalées par le link-checker cron V2.
 */
async function loadArticleCitations(
  articleId: string,
): Promise<
  ReadonlyArray<{ url: string; title: string; publisher?: string; publishedAt?: string }>
> {
  const rows = await prisma.contentCitation.findMany({
    where: { articleId, externalReference: { isAlive: true } },
    include: { externalReference: true },
  });
  return rows.map((c) => ({
    url: c.externalReference.url,
    title: c.externalReference.title,
    ...(c.externalReference.publisher ? { publisher: c.externalReference.publisher } : {}),
    ...(c.externalReference.publishedAt
      ? { publishedAt: c.externalReference.publishedAt.toISOString() }
      : {}),
  }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const meta = await metadonneesActualite(props);
  // Refonte 2027 : mêmes métadonnées (title, description, Open Graph viennent de la brève), `noindex` en aperçu admin.
  if (await pageNouvelle("actualite", (await props.params).locale)) {
    return avecApercu("actualite", meta);
  }
  return meta;
}

async function metadonneesActualite({ params }: Props): Promise<Metadata> {
  const { locale, slug: slugBrut } = await params;
  const slug = decoderSlugUrl(slugBrut);
  if (!hasLocale(routing.locales, locale)) return {};
  if (locale !== "fr") return {};
  const t = await loadNewsArticle(slug);
  if (!t) {
    // Audit indexation 2026-05-15 P0-7 — si l'article est archivé/rollback, on
    // émet une metadata "tombstone" avec robots noindex,nofollow pour signaler
    // la disparition à Google (soft-410). Cf. `server/content-gen/tombstone.ts`.
    const tombstone = await findArticleTombstone(slug);
    if (tombstone) {
      return {
        // La marque « · Axion-IA.com » est ajoutée par le gabarit du layout : ne pas l'écrire ici.
        title: `${tombstone.title} · Ressource retirée`,
        robots: { index: false, follow: false },
      };
    }
    // P0 soft-404 (2026-06-21) — slug actualité inconnu SANS tombstone. Comme
    // `dynamicParams=true`, Next rend la page on-demand : un `return {}` héritait
    // du `robots: index, follow` du layout → URL inexistante servie en 200
    // indexable (soft-404). On force noindex/nofollow explicite (la page appelle
    // aussi `notFound()`). Même correctif que blog/[slug].
    return { robots: { index: false, follow: false } };
  }

  const meta = await buildProductMetadata({
    locale,
    path: `/actualites/${slug}`,
    title: t.metaTitle ?? t.title,
    description: descriptionActualite(t),
    ogType: "article", // VIS-05/SEO-05
    // 🔴 Recensement OG 2026-08-17 — les 49 actualités servaient TOUTES la carte
    // générique `/api/og`, alors que `t.ogImage` était déjà chargé quelques
    // lignes plus bas… pour le seul JSON-LD. La donnée existait, la page la
    // lisait, et le partage social ne la voyait pas. Même résolution que
    // `/blog/[slug]` : surcharge console, puis hero, puis carte générique.
    // `slug` passé aussi : le manifeste de rapatriement est indexé par slug, et
    // rien n'interdit qu'une actualité y figure un jour. Aujourd'hui le script
    // ne parcourt que le sitemap du blog — une actualité n'y est donc pas, et
    // retombe simplement sur sa hero.
    ...resoudreImagePartageArticle(
      {
        ogImage: t.ogImage,
        featuredImage: t.article.featuredImage,
        slug,
        categorySlug: t.article.category?.slug ?? null,
      },
      SITE_URL,
    ),
    // SEO news 2026 — OG article:* (fraîcheur + attribution, lus par
    // Facebook/LinkedIn/crawlers news) + autodiscovery du flux RSS section.
    rssFeed: `${SITE_URL}/fr/actualites/feed.xml`,
    article: {
      ...(t.article.publishedAt ? { publishedTime: t.article.publishedAt.toISOString() } : {}),
      ...(t.updatedAt ? { modifiedTime: t.updatedAt.toISOString() } : {}),
      authors: [founderUrl()],
      ...(t.article.newsCategory ? { section: t.article.newsCategory } : {}),
    },
  });

  // Anti-doorway HCU 2024 — robots dérivé du tier (cohérence § 28.5 + § 21).
  const tier = t.article.indexationTier;
  if (tier === "tier_2_noindex_follow") {
    return { ...meta, robots: { index: false, follow: true } };
  }
  if (tier === "tier_3_noindex_nofollow") {
    return { ...meta, robots: { index: false, follow: false } };
  }
  return meta;
}

export default async function NewsArticlePage({ params }: Props) {
  const { locale, slug: slugBrut } = await params;
  const slug = decoderSlugUrl(slugBrut);
  if (!hasLocale(routing.locales, locale)) notFound();
  // FR-only (doctrine v1.2) — EN redirigé vers FR. Permanent (308) : aligné sur
  // la doctrine 301 EN→FR de proxy.ts (fix anti-307 2026-07-31).
  if (locale !== "fr") permanentRedirect(`/fr/actualites/${slug}`);
  setRequestLocale(locale);

  const t = await loadNewsArticle(slug);
  if (!t) {
    // Audit indexation 2026-05-15 P0-5 — chercher dans ArticleSlugHistory avant
    // de rendre Tombstone/404. Si rename slug, redirect permanent vers le slug
    // courant (préserve SEO accumulé). Doit être avant le tombstone (slug renommé
    // peut toujours être published).
    // Fix 2026-07-31 — `redirect()` émettait un 307 Temporary (Google ne
    // consolide pas) ; `permanentRedirect()` émet le 308 attendu.
    const redirectInfo = await findArticleSlugRedirect(slug, "fr");
    if (redirectInfo && !(redirectInfo.section === "actualites" && redirectInfo.newSlug === slug)) {
      permanentRedirect(`/fr/${redirectInfo.section}/${redirectInfo.newSlug}`);
    }

    // Audit indexation 2026-05-15 P0-7 — soft-410 si l'article est archived ou
    // rolled-back en draft. Render un Tombstone avec noindex,nofollow plutôt
    // qu'un 404 silent. IndexNow URL_DELETED ping déjà envoyé par
    // archiveArticle()/deleteArticle() côté server action.
    const tombstone = await findArticleTombstone(slug);
    if (tombstone) {
      // Refonte 2027 : même message, mêmes signaux « noindex », habillage de la page 404.
      if (await pageNouvelle("actualite", locale)) {
        const { ActualiteRetiree2027 } = await import("./_v2027/Retiree");
        return (
          <ActualiteRetiree2027 titre={tombstone.title} raison={tombstone.reason} locale={locale} />
        );
      }
      return (
        <Tombstone
          title={tombstone.title}
          reason={tombstone.reason}
          backHref="/actualites"
          backLabel="Voir les actualités récentes"
        />
      );
    }
    notFound();
  }

  if (await pageNouvelle("actualite", locale)) {
    const { CorpsActualite2027 } = await import("./_v2027/Corps");
    return <CorpsActualite2027 t={t} slug={slug} />;
  }

  const article = t.article;
  const wordCount = compterMotsTexte(t.bodyText ?? t.body);
  const sourceUrl = article.newsSourceUrl;
  const sourceName = article.newsSourceName;

  // NewsArticle JSON-LD ne s'émet que si la source RSS est tracée (compliance
  // § 28.3 — citation source obligatoire).
  // Photo Unsplash sans crédit complet : pas affichée, donc pas déclarée (illustration à la place).
  const imageDeclaree = t.ogImage ?? article.featuredImage;
  const imageUrl =
    imageDeclaree &&
    (!estUrlPhotoUnsplash(imageDeclaree) ||
      photoAffichable(imageDeclaree, {
        nom: article.featuredImagePhotographerName,
        url: article.featuredImagePhotographerUrl,
      }))
      ? imageDeclaree
      : undefined;
  const section = article.newsCategory ?? article.category?.id ?? undefined;
  // F131 — alt et crédit photo du JSON-LD = ceux de la page (même calcul que le blog). Seulement
  // quand l'image déclarée EST la photo de couverture ; une image de partage distincte reste telle
  // quelle (pas de crédit d'une autre photo). Le nom de la source média reste dans `sourceName`.
  const imageNews =
    imageUrl && imageUrl === article.featuredImage
      ? champsImageJsonLd({
          src: article.featuredImage,
          alt: article.featuredImageAltFr,
          titre: t.title,
          locale: "fr",
          photographerName: article.featuredImagePhotographerName,
          photographerUrl: article.featuredImagePhotographerUrl,
          siteUrl: SITE_URL,
        })
      : null;

  // P1-18 — Article.citation[] array depuis les ContentCitation persistées.
  // Query séparée car Article n'expose pas la relation inverse Prisma.
  const citations = await loadArticleCitations(article.id);

  // Chantier templates 2026-06-21 — FAQ (Article.faqJson, jamais rendue) +
  // date de dernière mise à jour visible (avant : seulement « Publié le »).
  const faqItemsBruts = parseFaqItems(article.faqJson);
  const keyTakeaway = article.keyTakeaway ?? null;
  const expertQuote =
    article.expertQuoteName && article.expertQuoteText
      ? {
          name: article.expertQuoteName,
          title: article.expertQuoteTitle ?? null,
          text: article.expertQuoteText,
        }
      : null;
  const updatedIso = t.updatedAt ? t.updatedAt.toISOString().slice(0, 10) : null;
  const showUpdated =
    t.updatedAt != null &&
    article.publishedAt != null &&
    t.updatedAt.getTime() !== article.publishedAt.getTime();

  // VIS-14 — NewsArticle émis SYSTÉMATIQUEMENT (avant : seulement si source
  // tracée → une actu éditoriale sans source n'avait aucun JSON-LD article).
  // La source (isBasedOn) reste conditionnelle côté factory.
  const newsJsonLd = buildNewsArticleJsonLd({
    title: t.title,
    description: descriptionActualite(t),
    slug,
    locale: "fr",
    publishedAt: article.publishedAt ?? article.createdAt,
    updatedAt: t.updatedAt,
    wordCount,
    urlSegment: "actualites",
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(sourceName ? { sourceName } : {}),
    ...(imageNews
      ? imageNews
      : imageUrl
        ? {
            imageUrl: imageUrl.startsWith("http")
              ? imageUrl
              : `${SITE_URL}${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`,
          }
        : { imagesJsonLd: imagesJsonLdIllustration(article.category?.slug, SITE_URL) }),
    auteur: auteurArticleJsonLd(),
    ...(section ? { section } : {}),
    ...(article.publishedAtDateline ? { dateline: article.publishedAtDateline } : {}),
    ...(citations.length > 0 ? { citations } : {}),
  });

  // 02/12/2026 — décision de Williams : les actualités sont signées par lui (Person complet
  // dans le NewsArticle ; la byline visible n'émet pas de second Person).
  const byline = bylineAuteurArticle("fr");

  // VIS-10 — articles connexes (anti dead-end de maillage : la page news n'en
  // avait aucun). Tier-1 only (anti-doorway).
  const related = await findRelatedArticles({
    currentSlug: slug,
    currentTitle: t.title,
    locale: "fr",
    limit: 4,
  });
  // Refonte 2026-06-22 — People Also Ask (parité maillage /blog).
  const peopleAlsoAsk = await loadPeopleAlsoAsk(slug, "fr");
  const adjacentNews = await loadAdjacentArticlesByType(slug, "fr", "news");

  const breadcrumbItems = [
    { href: "/actualites", label: "Actualités" },
    { href: `/actualites/${slug}`, label: t.title },
  ];

  // VIS-01 (fix C3 2026-06-15) — `bodyText` = prose plate (cas normal) rendue en
  // paragraphes. Si `bodyText` absent, `body` = HTML content-gen → on le rend
  // sanitisé (whitelist anti-XSS) au lieu d'échapper les balises littéralement
  // (bug VIS-01 latent : `<p>{html}</p>` afficherait `<h2>…</h2>` en clair).
  // Refonte templates 2026-06-22 — TOC + ancres h2 (gap audit confirmé :
  // /actualites n'avait ni sommaire ni ancres). buildToc injecte les id sur les
  // h2 du HTML sanitisé et renvoie les items ; ne s'applique qu'au body HTML
  // content-gen (le bodyText plat n'a pas de headings).
  // 2026-07-04 (fix « blocosse ») — Le contenu content-gen d'une news est persisté
  // sous DEUX formes : `body` = HTML riche (h2/h3/h4, listes, callouts) et
  // `bodyText` = version texte plate (balises strippées). L'ancien test
  // `t.bodyText ? plat : html` tombait TOUJOURS dans la branche texte plat (une news
  // content-gen a toujours un `bodyText` non vide) → mur de <p>, sans hiérarchie de
  // titres, sans `.prose-axionia`, sans sommaire : d'où l'aspect « blocosse ». On
  // rend désormais le HTML (avec ancres TOC + prose) dès que `body` contient des
  // balises de bloc — même comportement que /blog. Le texte plat ne sert plus que de
  // fallback pour un `body` réellement dépourvu de HTML (ancien contenu legacy).
  const hasHtmlBody =
    typeof t.body === "string" && /<(h[1-6]|p|ul|ol|blockquote|table|figure|div)\b/i.test(t.body);
  // Audit B (2026-11-26) — un seul bloc « Sources » : avant `buildToc` (sommaire).
  const newsBodyToc = hasHtmlBody
    ? buildToc(
        unSeulBlocSources(
          franciserAlts(sansDocumentsInternes(sanitizeContentGenHtml(t.body)), t.title),
          aDesSourcesAffichables(citations.map((c) => ({ name: c.title, url: c.url }))),
        ),
      )
    : null;
  // GEO-079/081 — voir `@/lib/content/liens-internes` : les liens internes des
  // corps persistes sont ecrits sans prefixe de langue et redirigent chacun.
  const bodyHtmlFallback = newsBodyToc ? prefixerLiensInternes(newsBodyToc.html, locale) : null;
  // Audit 2026-12 (P7) — même règle que /blog : si le corps porte déjà une FAQ, on n'affiche que
  // les questions de `faqJson` qu'il ne contient pas, et la page émet UN SEUL FAQPage.
  const { restantes: faqItems, jsonLd: faqCorpsJsonLd } = faqPageUnique(
    faqItemsBruts,
    bodyHtmlFallback,
    updatedIso,
  );
  const faqJsonLdParLaPage = faqCorpsJsonLd !== null;
  const tocItems: TocItem[] = newsBodyToc
    ? newsBodyToc.toc.map((h) => ({ anchor: h.id, title: h.text, level: 2 as const }))
    : [];
  const pageUrl = `${SITE_URL}/fr/actualites/${slug}`;
  const paragraphs = (t.bodyText ?? "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  // TL;DR Canonical Answer (audit AEO/GEO 2026-05-15 § 3.5) — source = excerpt
  // si présent, sinon les 2 premières phrases du body (fallback). null si rien
  // d'exploitable → AnswerCard pas rendu.
  const tldrText = deriveTldr(t.excerpt, t.bodyText ?? t.body);

  const tierBadge =
    article.indexationTier === "tier_1_indexable"
      ? "Actualité vérifiée"
      : article.indexationTier === "tier_2_noindex_follow"
        ? "Brève (non indexée)"
        : "Archive";

  // Accent éditorial du titre (parité /blog) — la queue rend en serif italique
  // terracotta via `titleEm` du <Section spacing="compact">.
  const titleParts = splitTitleEm(t.title);
  const leadAffiche =
    t.title.indexOf(" : ") > 0 ? `${titleParts.lead.trimEnd()} :` : titleParts.lead;
  // Un seul « Mis à jour le » visible : celui de l'en-tête (près du titre).
  // Pas de bannière ni de date dans AuthorByline (doublons retirés).

  // Gabarits v2 (PR M-A1) : habillage de la page derrière l'interrupteur BLOG_GABARITS_V2,
  // éteint par défaut. Insertion unique : tout le calcul ci-dessus est conservé, le JSON-LD
  // et les metadata restent ceux de la V1. Import dynamique : le JavaScript du gabarit n'est
  // exécuté que derrière la garde ; en revanche webpack rattache sa feuille de style à la
  // route même interrupteur coupé (mesuré : ≈ +11 Ko gz de CSS, bornée à [data-gabarit]).
  if (gabaritsV2Actifs()) {
    const { GabaritActualite } = await import("@/components/article-v2/gabarits/GabaritActualite");
    return (
      <>
        <GabaritActualite
          locale="fr"
          lienMarkdown={paliersIndexable(t.article.indexationTier)}
          slug={slug}
          // `splitTitleEm` coupe « X : Y » avant les deux-points : le gabarit v2 le garde (le titre se lit en entier).
          titre={{
            lead: t.title.indexOf(" : ") > 0 ? `${titleParts.lead.trimEnd()} :` : titleParts.lead,
            em: titleParts.em,
          }}
          titreComplet={t.title}
          chapo={t.excerpt ?? null}
          categorie={article.newsCategory ?? "Actualité IA"}
          publieLe={
            article.publishedAt
              ? {
                  iso: article.publishedAt.toISOString(),
                  lisible: article.publishedAt.toLocaleDateString("fr-FR", {
                    timeZone: "UTC",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }),
                  jour: String(article.publishedAt.getUTCDate()),
                }
              : null
          }
          misAJourLe={
            showUpdated && t.updatedAt
              ? {
                  iso: t.updatedAt.toISOString(),
                  lisible: t.updatedAt.toLocaleDateString("fr-FR", {
                    timeZone: "UTC",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }),
                }
              : null
          }
          minutesLecture={wordCount > 0 ? Math.max(1, Math.round(wordCount / 220)) : null}
          source={sourceName ? { nom: sourceName, url: sourceUrl ?? null } : null}
          photo={{
            // Sans photo (tous les nouveaux articles) : illustration de rubrique, alt en français.
            src: article.featuredImage ?? urlIllustrationArticle(article.category?.slug),
            alt: article.featuredImage
              ? altFrOuNull(article.featuredImageAltFr, t.title)
              : altIllustrationParCategorie(article.category?.slug),
            photographerName: article.featuredImagePhotographerName ?? null,
            photographerUrl: article.featuredImagePhotographerUrl ?? null,
          }}
          tldr={tldrText}
          pointCle={keyTakeaway}
          html={bodyHtmlFallback}
          paragraphes={paragraphs}
          tocItems={tocItems}
          pageUrl={pageUrl}
          filAriane={breadcrumbItems}
          faqItems={faqItems}
          faqJsonLdParLaPage={faqJsonLdParLaPage}
          citations={citations.map((c) => ({ name: c.title, url: c.url }))}
          expertQuote={expertQuote}
          dateMiseAJourIso={updatedIso}
          bylineAuteur={byline}
          questionsAssociees={peopleAlsoAsk}
          suggestions={related.map((r) => ({
            href: `/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
            title: r.title,
            excerpt: r.excerpt,
            publishedAt: r.publishedAt,
            readingTime: r.readingTime,
            ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
          }))}
          precedentSuivant={{ prev: adjacentNews.prev, next: adjacentNews.next }}
          jsonLd={[
            ...(newsJsonLd ? [newsJsonLd] : []),
            ...(faqCorpsJsonLd ? [faqCorpsJsonLd] : []),
          ]}
        />
        <LiensCommerciaux contexte="article" slug={slug} depuis="actualite" />
      </>
    );
  }

  return (
    <>
      {/* Refonte templates 2026-06-22 — barre de progression de lecture (CSS, 0 JS). */}
      <div className="reading-progress" aria-hidden="true" />

      {/* P1-17 — alternate format markdown brut pour LLM ingestion (Cursor /
          Claude Code / Perplexity Spaces). React 19 hoist auto vers <head>. */}
      {paliersIndexable(t.article.indexationTier) ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={`/api/markdown/actualites/${slug}`}
          title={`${t.title} (markdown)`}
        />
      ) : null}
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      <Section
        titleAs="h1"
        eyebrow={article.newsCategory ?? "Actualité IA"}
        // P1 — `splitTitleEm` coupe « X : Y » avant les deux-points : on les remet (comme le gabarit v2).
        title={leadAffiche}
        titleEm={titleParts.em}
        description={t.excerpt ?? undefined}
        // Photo hero À DROITE du titre (parité /blog 2026-06-24). LCP critique →
        // priority. Ratio 16/9 réservé (CLS = 0), cadre premium (rounded-2xl +
        // bordure + ombre). Rendue uniquement si Article.featuredImage existe.
        media={
          article.featuredImage &&
          (!estUrlPhotoUnsplash(article.featuredImage) ||
            photoAffichable(article.featuredImage, {
              nom: article.featuredImagePhotographerName,
              url: article.featuredImagePhotographerUrl,
            })) ? (
            <figure className="m-0">
              <div className="border-border/60 shadow-card relative aspect-[16/9] w-full overflow-hidden rounded-2xl border">
                <Image
                  src={
                    estUrlPhotoUnsplash(article.featuredImage)
                      ? urlUnsplashLargeur(article.featuredImage, 1200)
                      : article.featuredImage
                  }
                  alt={altFrOuNull(article.featuredImageAltFr, t.title) ?? t.title}
                  fill
                  priority
                  unoptimized={estUrlPhotoUnsplash(article.featuredImage)}
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="object-cover"
                />
              </div>
              <UnsplashCredit
                photographerName={article.featuredImagePhotographerName}
                photographerUrl={article.featuredImagePhotographerUrl}
              />
            </figure>
          ) : undefined
        }
      >
        <Container className="text-fg-muted mt-8 flex flex-wrap items-center gap-3 text-sm">
          <Badge variant="neutral">{tierBadge}</Badge>
          <Link
            href={byline.href as never}
            className="hover:text-terracotta-deep focus-visible:ring-terracotta rounded-sm font-medium transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Par {byline.nom}
          </Link>
          {article.publishedAt ? (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={article.publishedAt.toISOString()} className="tabular-nums">
                Publié le {article.publishedAt.toLocaleDateString("fr-FR", { timeZone: "UTC" })}
              </time>
            </>
          ) : null}
          {showUpdated && t.updatedAt ? (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={t.updatedAt.toISOString()} className="tabular-nums">
                Mis à jour le {t.updatedAt.toLocaleDateString("fr-FR", { timeZone: "UTC" })}
              </time>
            </>
          ) : null}
          {sourceName ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Source :{" "}
                {sourceUrl ? (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-terracotta-deep underline"
                  >
                    {sourceName}
                  </a>
                ) : (
                  sourceName
                )}
              </span>
            </>
          ) : null}
        </Container>
      </Section>

      {/* Layout 2 colonnes (parité blog 2026-06-25) : rail SOMMAIRE sticky à
          GAUCHE + colonne de lecture à droite. Mobile-first : sous lg une seule
          colonne (le <details> Sommaire s'empile en haut). */}
      <Container
        className={
          tocItems.length >= 2 ? "lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12" : ""
        }
      >
        <div className="lg:col-start-1 lg:row-start-1">
          {tocItems.length >= 2 ? (
            <ArticleTOC items={tocItems} pageUrl={pageUrl} locale="fr" />
          ) : null}
        </div>

        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          {tldrText ? (
            <Section spacing="compact">
              <Container className="max-w-3xl">
                <AnswerCard
                  locale="fr"
                  {...(sourceName ? { sourceLabel: sourceName } : {})}
                  {...(sourceUrl ? { sourceUrl } : {})}
                >
                  {tldrText}
                </AnswerCard>
              </Container>
            </Section>
          ) : null}

          {/* « Point clé » (si renseigné). */}
          <ArticleKeyTakeaway text={keyTakeaway} locale="fr" />

          {/* A11y — <article> sémantique (contenu éditorial). */}
          <article>
            <Section spacing="compact">
              <Container className="text-fg max-w-[52rem] space-y-6 text-lg leading-relaxed">
                {bodyHtmlFallback ? (
                  <div
                    className="prose prose-axionia max-w-none"
                    dangerouslySetInnerHTML={{ __html: bodyHtmlFallback }}
                  />
                ) : (
                  paragraphs.map((p, idx) => <p key={`p-${idx}`}>{p}</p>)
                )}
              </Container>
            </Section>
          </article>

          {/* Carte auteur E-E-A-T EN BAS (parité blog). */}
          <Section spacing="compact">
            <Container className="max-w-[52rem]">
              <AuthorByline
                authorName={byline.nom}
                authorSlug={byline.slug}
                authorLinkedinUrl={byline.linkedinUrl}
                authorAvatarUrl={byline.avatarUrl}
                authorBio={byline.bio}
                publishedAt={article.publishedAt ?? null}
                emitJsonLd={false}
                locale="fr"
              />
            </Container>
          </Section>

          {/* Barre de partage + copier le lien. */}
          <ArticleShareBar url={pageUrl} title={t.title} locale="fr" />

          {/* Citation d'expert nommé (si renseignée). */}
          <ArticleExpertQuote quote={expertQuote} locale="fr" />

          {/* FAQ + Sources (briques partagées). */}
          <ArticleFaq
            items={faqItems}
            sansJsonLd={faqJsonLdParLaPage}
            locale="fr"
            dateModified={updatedIso}
          />
          <ArticleSources
            items={citations.map((c) => ({ name: c.title, url: c.url }))}
            locale="fr"
            // GEO-071 (audit GEO/AEO 2026-08-14) — la date de l'article ne peut PAS
            // servir d'etiquette « derniere verification » : elle affirmerait que les
            // sources ont ete controlees ce jour-la, ce que personne n'a fait.
            // Le bloc disparait tant qu'aucune vraie date n'existe — comportement
            // documente par le composant lui-meme (« pas de date = pas de bloc »).
            // Le branchement de la vraie donnee (`ExternalReference.lastVerifiedAt`)
            // est fait sur `/blog` ; ces deux familles ont un autre chargeur, elles
            // suivront dans un lot dedie plutot que d'etre bricolees ici.
            lastVerified={null}
          />

          {/* Transparence E-E-A-T (fraîcheur) — actualités = 30 j. */}
          <ArticleTransparencyBlock
            // GEO-071 (audit GEO/AEO 2026-08-14) — la date de l'article ne peut PAS
            // servir d'etiquette « derniere verification » : elle affirmerait que les
            // sources ont ete controlees ce jour-la, ce que personne n'a fait.
            // Le bloc disparait tant qu'aucune vraie date n'existe — comportement
            // documente par le composant lui-meme (« pas de date = pas de bloc »).
            // Le branchement de la vraie donnee (`ExternalReference.lastVerifiedAt`)
            // est fait sur `/blog` ; ces deux familles ont un autre chargeur, elles
            // suivront dans un lot dedie plutot que d'etre bricolees ici.
            lastVerified={null}
            updateCycleDays={30}
            locale="fr"
          />

          <Section spacing="compact">
            <Container className="max-w-3xl">
              <AiContentDisclaimer locale="fr" />
            </Container>
          </Section>

          {/* People Also Ask (parité /blog). */}
          <ArticlePeopleAlsoAsk items={peopleAlsoAsk} locale="fr" />
        </div>
      </Container>

      <SuggestedContent
        variant="articles"
        items={related.map((r) => ({
          // Route par type (parité /blog) : un guide/actualité connexe pointe
          // vers son hub canonique (évite un 308). Défaut sûr = blog.
          href: `/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
          title: r.title,
          excerpt: r.excerpt,
          publishedAt: r.publishedAt,
          readingTime: r.readingTime,
          ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
        }))}
        eyebrow="Articles connexes"
        title="À lire aussi"
        tone="sand"
        emitJsonLd
      />

      {/* Refonte 2026-06-22 — précédent / suivant (parité /blog). */}
      <ArticlePrevNext prev={adjacentNews.prev} next={adjacentNews.next} locale="fr" />

      {/* Refonte 2026-06-22 — newsletter (parité /blog). */}
      <ArticleNewsletterInline locale="fr" source="actualites-fin-article" />

      {/* Audit 2026-12 (M9) — liens vers l'offre et le rendez-vous, comme sur /blog. */}
      <LiensCommerciaux contexte="article" slug={slug} depuis="actualite" />

      <CtaBlock
        spacing="compact"
        title="Mettre en pratique"
        description="Démarrez par notre formation collective (1 journée)."
        cta={
          <Cta href="/formations" size="lg">
            Voir nos formations →
          </Cta>
        }
        tone="dark"
      />

      {newsJsonLd ? <JsonLd data={newsJsonLd} /> : null}
      {faqCorpsJsonLd ? <JsonLd data={faqCorpsJsonLd} /> : null}
      {/* AEO/GEO 2026 — BreadcrumbList émis par le composant <Breadcrumbs> ci-dessus
          (chaîne complète avec Accueil, standard site). L'ancien script explicite
          dupliquait le nœud (et omettait l'Accueil) → retiré 2026-07-03. */}
    </>
  );
}
