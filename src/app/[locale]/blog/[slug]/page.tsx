import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { franciserAlts } from "@/server/content-gen/blog/transformations";
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import type { Metadata } from "next";
import { EncartEnVideo } from "@/components/videos/EncartEnVideo";
import { themeDeCategorieBlog } from "@/server/videos/encarts";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect } from "next/navigation";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import Image from "next/image";
import { routing, STATIC_LOCALES, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { altImageArticle } from "@/lib/image-alt-fr";
import {
  altIllustrationParCategorie,
  imagesJsonLdIllustration,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { CHEMIN_JOURNEE_IA } from "@/content/journee-ia-commun";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { LiensCommerciaux } from "@/components/sections/LiensCommerciaux";
import { QualiopiContentBadge } from "@/components/qualiopi/QualiopiContentBadge";
import { neutraliserSelonInterrupteur } from "@/components/qualiopi/affirmations-en-base";
import { AnswerCard } from "@/components/marketing/AnswerCard";
import { reponseDejaDansCorps } from "@/lib/blog/reponse-directe-doublon";
import { AiContentDisclaimer } from "@/components/marketing/AiContentDisclaimer";
import { AuthorByline } from "@/components/knowledge/public/AuthorByline";
import { resoudreImagePartageArticle } from "@/lib/seo/og-image-article";
import { ArticleTOC, extractTocItems, type TocItem } from "@/components/seo/ArticleTOC";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { getAllBlogSlugs } from "@/content/transversal";
import {
  buildProductMetadata,
  buildArticleJsonLd,
  ensureArticleMetaDescription,
  SITE_URL,
} from "@/lib/seo";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import {
  loadBlogArticleForView,
  loadAdjacentArticles,
  loadPeopleAlsoAsk,
  chargerJobGabarit,
} from "@/server/content-gen/blog/loader";
import { casAMasquer } from "@/server/content-gen/quality/controle-cas-io";
import { isRenderableBlogCategorySlug } from "@/server/content-gen/blog/category-loader";
import { ArticlePrevNext } from "@/components/content-gen/ArticlePrevNext";
import { ArticlePeopleAlsoAsk } from "@/components/content-gen/ArticlePeopleAlsoAsk";
import { ArticleNewsletterInline } from "@/components/content-gen/ArticleNewsletterInline";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";
import { gabaritPourJob, type GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { ArticleGabarit } from "@/components/article-v2/ArticleGabarit";
import { findArticleTombstone } from "@/server/content-gen/tombstone";
import { Tombstone } from "@/components/content-gen/Tombstone";
import { findArticleSlugRedirect } from "@/server/content-gen/slug-history";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { champsImageJsonLd } from "@/lib/images/image-json-ld";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { ArticleFaq, itemsPourJsonLd } from "@/components/content-gen/ArticleFaq";
import { ArticleSources, aDesSourcesAffichables } from "@/components/content-gen/ArticleSources";
import { ArticleKeyTakeaway } from "@/components/content-gen/ArticleKeyTakeaway";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { ArticleShareBar } from "@/components/content-gen/ArticleShareBar";
import { ArticleTransparencyBlock } from "@/components/content-gen/ArticleTransparencyBlock";
import { SuggestedContent } from "@/components/suggested/SuggestedContent";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { getVille } from "@/content/villes";
import { titrePageAvecVille } from "@/lib/blog/titre-page-ville";
// VIS-01 (audit visibilité 2026-06-05) — rendu HTML sanitisé du body des
// articles DB (bodyHtml) + injection d'ancres h2. Aligne /blog sur le chemin
// correct déjà utilisé par /connaissances (avant : parseBody rendait le HTML
// en texte échappé → balises visibles, 0 titre/lien/mise en forme).
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { buildToc } from "@/lib/knowledge/article-enrich";
import {
  chapoDeRepli,
  compterMotsTexte,
  texteDuCorps,
  unSeulBlocSources,
} from "@/server/content-gen/shared/sources-et-chapo";
import { nettoyerCitations } from "@/lib/blog/citations-affichees";
// H3 (audit grounding 2026-06-05) — résout les tokens prix {{price:...}} au
// rendu (no-op si aucun) : filet anti-fuite de token brut + cohérence SSOT.
import { collapsePriceProseDuplicates, resolvePriceTokens } from "@/content/pricing-tokens";
// VIS-09 — articles DB (content-gen, auteur Manon) émis via la factory
// BlogPosting (type correct + author @id résolu + AI Act + image hero).
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";
import { buildBlogPostingEquipeJsonLd } from "@/lib/seo-content-gen-factories";
import { FOUNDER, founderUrl } from "@/lib/brand";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { AUTEUR_ARTICLE, auteurArticleJsonLd, slugAuteurArticle } from "@/lib/blog/auteur-article";
import { avecEditeurEtAuteur } from "../editeur-article";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { dateLisible } from "@/lib/date-lisible";

// Sprint 8 V2 : ISR Next 16 — la route est pré-rendue au build pour les slugs
// FS connus (generateStaticParams) puis re-validée toutes les heures. Les
// nouveaux articles publiés en DB (Article table via content-gen factory)
// sont rendus à la demande au premier hit puis cachés 1h.
export const revalidate = 3600;
export const dynamicParams = true;

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateStaticParams() {
  // V1 : seulement les slugs FS connus. Les slugs DB sont rendus on-demand
  // (Next 16 ISR fallback="blocking" implicite quand dynamicParams=true).
  const slugs = getAllBlogSlugs();
  return STATIC_LOCALES.flatMap((locale) => slugs.map((slug) => ({ locale, slug })));
}

/** Métadonnées de la version v2027 : identiques à l'ancienne (même titre, description, canonique, Open Graph) ; seul l'aperçu ajoute `noindex`. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const meta = await metadonneesArticle(props);
  const { locale } = await props.params;
  if (await pageNouvelle("blog-article", locale)) return avecApercu("blog-article", meta);
  return meta;
}

async function metadonneesArticle({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Même neutralisation Qualiopi que le corps (cf. le rendu plus bas).
  const view = neutraliserSelonInterrupteur(await loadBlogArticleForView(slug, locale));
  if (!view) {
    // Audit indexation 2026-05-15 P0-7 — soft-410 tombstone metadata.
    if (locale === "fr") {
      const tombstone = await findArticleTombstone(slug);
      if (tombstone) {
        return {
          // La marque « · Axion-IA.com » est ajoutée par le gabarit du layout : ne pas l'écrire ici.
          title: `${tombstone.title} · Ressource retirée`,
          robots: { index: false, follow: false },
        };
      }
    }
    // P0 soft-404 (2026-06-21) — slug inconnu SANS tombstone. Avant : `return {}`
    // → métadonnées vides → la page héritait du `robots: index, follow` du
    // `[locale]/layout.tsx` et était servie en 200 INDEXABLE (Google indexait des
    // URLs blog inexistantes à l'infini = gaspillage de crawl + soft-404). On
    // émet désormais un noindex/nofollow explicite (la page appelle aussi
    // `notFound()` → rendu `[locale]/not-found.tsx`). Aligné avec le catch-all.
    return { robots: { index: false, follow: false } };
  }
  // V-07 sprint UX 2026-05-22 — préfère DB metaTitle/metaDescription si fournis
  // (champs SEO-tunés au moment de la rédaction Manon ou via factory content-gen).
  // Fallback : title + excerpt rétrocompatible articles FS.
  // P0 qualité 2026-06-25 — plancher 140-160 car sur la meta description ARTICLE.
  // `ensureArticleMetaDescription` (seo.ts) garde la metaDescription DB si déjà
  // assez longue, sinon retombe sur excerpt/directAnswer puis tronque proprement.
  const articleDescription = ensureArticleMetaDescription(view.metaDescription ?? view.excerpt, {
    excerpt: view.excerpt,
    directAnswer: view.directAnswer,
  });
  const meta = await buildProductMetadata({
    locale,
    path: `/blog/${slug}`,
    title: titrePageAvecVille({
      metaTitle: view.metaTitle,
      title: view.title,
      nomVille: view.villeSlug ? getVille(view.villeSlug)?.nameFr : null,
    }),
    description: articleDescription,
    ogType: "article", // VIS-05/SEO-05
    // Autodécouverte du flux RSS du blog (comme /actualites) : <link rel="alternate" type="application/rss+xml">.
    rssFeed: `${SITE_URL}/fr/blog/feed.xml`,
    // D2 (VIS-08) — utilise la hero réelle comme og:image quand dispo (au lieu
    // de la carte /api/og générique) pour les partages sociaux + previews LLM.
    //
    // 🔴 Recensement OG 2026-08-17 — la hero était le SEUL candidat, ce qui
    // rendait muet le champ « URL de l'image OG » de la console. L'ordre de
    // priorité vit désormais dans `resoudreImagePartageArticle`, partagé avec
    // `/actualites/[slug]` : surcharge console, puis hero, puis carte générique.
    ...resoudreImagePartageArticle({ ...view, slug }, SITE_URL),
    // GEO-142 (audit GEO/AEO 2026-08-14) — les 126 articles de blog n'émettaient
    // AUCUNE balise `article:*`, alors que `/actualites/[slug]` les émet depuis
    // toujours par le même mécanisme. Mesuré en production le 2026-08-16 :
    // 0 balise `property="article:*"` sur un article de blog, 2 sur une
    // actualité. Facebook, LinkedIn et les crawlers news lisent ces balises
    // pour dater et attribuer un contenu.
    //
    // ⚠️ Les valeurs sont REPRISES du JSON-LD de la même page (l.356-364), pas
    // recalculées : le signal porteur reste `datePublished`/`dateModified`, et
    // deux sources de date sur une même page finissent toujours par diverger.
    article: {
      ...(view.publishedAt ? { publishedTime: view.publishedAt } : {}),
      ...((view.updatedAt ?? view.publishedAt)
        ? { modifiedTime: view.updatedAt ?? view.publishedAt }
        : {}),
      ...(view.author ? { authors: [founderUrl()] } : {}),
      ...(view.category ? { section: view.category } : {}),
      ...(view.tags.length > 0 ? { tags: [...view.tags] } : {}),
    },
  });
  // Anti-doorway HCU 2024 — meta robots dérivé du tier (Sprint 14.10).
  // tier-1-indexable = index follow (sitemap inclus) · tier-2 = noindex follow
  // (crawlable mais non indexé) · tier-3 = noindex nofollow.
  if (view.tier === "tier-2-noindex-follow") {
    return { ...meta, robots: { index: false, follow: true } };
  }
  if (view.tier === "tier-3-noindex-nofollow") {
    return { ...meta, robots: { index: false, follow: false } };
  }
  // Contrôle d'honnêteté des études de cas (P-CAS) : filet TEMPORAIRE. Un cas qui ne passe
  // pas le contrôle est noindex,follow tant qu'il n'est pas réécrit ; dès qu'il passe, il
  // redevient indexable tout seul. Règle de rendu, rien n'est écrit ni supprimé en base.
  // Les autres types ne sont pas touchés ; la lecture du type est propre au helper.
  if (await casAMasquer(view, locale)) {
    return { ...meta, robots: { index: false, follow: true } };
  }
  return meta;
}

// Découpe heuristique du titre en `lead` + `em` (em = portion serif italique
// terracotta). Règle :
// 1. Si le titre contient « : » (FR) ou « : » (EN), on coupe au séparateur :
//    la partie après le « : » devient l'em (gold case « IA Custom : quand est-ce
//    vraiment nécessaire ? »).
// 2. Sinon on italicise les 2 derniers mots si le titre fait 4+ mots,
//    sinon le dernier mot. Cela donne une accroche sobre cohérente avec
//    le pattern /blog index `display-editorial` + serif italique.
/**
 * Dérive le texte TL;DR (Canonical Answer pattern AEO/GEO 2026 § 3.5).
 * Priorité : `excerpt` (champ Prisma curé éditorialement) → fallback 2
 * premières phrases du body. Retourne `null` si rien d'exploitable.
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

function splitTitleEm(title: string): { lead: string; em: string } {
  const colonFr = title.indexOf(" : ");
  if (colonFr > 0) {
    return { lead: `${title.slice(0, colonFr)} :`, em: title.slice(colonFr + 3) };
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

type Block = { kind: "p"; text: string } | { kind: "ol"; items: ReadonlyArray<string> };

// Découpe un body BlogPost (string monolithique) en blocs lisibles.
// Heuristique :
// - Si le body contient une énumération « 1) … 2) … 3) … » : split en
//   intro paragraphe + <ol> d'items + outro paragraphe optionnel.
// - Sinon split par phrase (lookbehind `.` + espace + capital) : 1 phrase
//   = 1 paragraphe. Donne un rythme de lecture éditorial.
//
// Cible : passer du single `<p>` d'origine (audit V14 D4 densité 1/3) à un
// rendu multi-paragraphe avec respiration verticale (D4 → 3/3).
function parseBody(body: string): Block[] {
  const trimmed = body.trim();
  const enumPattern = /\s\d+\)\s+/g;
  const matches = [...trimmed.matchAll(enumPattern)];

  if (matches.length >= 2) {
    const blocks: Block[] = [];
    const firstIdx = matches[0]!.index ?? 0;
    const intro = trimmed
      .slice(0, firstIdx)
      .trim()
      .replace(/\s*:\s*$/, "")
      .trim();
    if (intro) blocks.push({ kind: "p", text: intro + (intro.endsWith(".") ? "" : ".") });

    const items: string[] = [];
    let outro = "";
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i]!;
      const start = (m.index ?? 0) + m[0].length;
      const end =
        i + 1 < matches.length ? (matches[i + 1]!.index ?? trimmed.length) : trimmed.length;
      let itemText = trimmed.slice(start, end).trim();
      itemText = itemText.replace(/[,]$/, "");

      if (i === matches.length - 1) {
        // Dernier item : tenter d'extraire l'outro (« X. ¶Capital… »)
        const outroMatch = itemText.match(/^(.*?[.)])\s+([A-ZÀÉÈÔÎ].*)$/s);
        if (outroMatch) {
          itemText = outroMatch[1]!;
          outro = outroMatch[2]!.trim();
        }
      }
      items.push(itemText.replace(/\.$/, "").trim());
    }
    blocks.push({ kind: "ol", items });
    if (outro) blocks.push({ kind: "p", text: outro });
    return blocks;
  }

  // Pas d'énumération — split phrase par phrase.
  const sentences = trimmed.split(/(?<=\.)\s+(?=[A-ZÀÉÈÔÎ])/);
  if (sentences.length <= 1) return [{ kind: "p", text: trimmed }];
  return sentences.map((s) => ({ kind: "p", text: s.trim() }));
}

export default async function BlogArticle({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Audit Qualiopi du 16/10/2026 — des articles EN BASE affirment ou nient la
  // certification d'Axion-IA.com (corps, tableau, FAQ). Neutralisés au rendu selon
  // l'interrupteur, sans toucher la base : cf. `affirmations-en-base.ts`.
  const viewLue = neutraliserSelonInterrupteur(await loadBlogArticleForView(slug, loc));
  const view = viewLue && { ...viewLue, citations: nettoyerCitations(viewLue.citations) };
  if (!view) {
    // Audit indexation 2026-05-15 P0-5 — redirect permanent via ArticleSlugHistory
    // si rename slug. Préserve SEO accumulé (avant patch : 404 immédiat = perte
    // totale du link juice). FR + EN supportés.
    // Fix 2026-07-31 — `redirect()` émettait un 307 Temporary : Google ne
    // consolide pas les signaux sur un 307 et re-crawle l'ancien slug
    // indéfiniment (même doctrine anti-307 que proxy.ts). `permanentRedirect()`
    // émet le 308 attendu par le commentaire d'origine.
    const redirectInfo = await findArticleSlugRedirect(slug, loc as "fr" | "en");
    if (redirectInfo && !(redirectInfo.section === "blog" && redirectInfo.newSlug === slug)) {
      permanentRedirect(`/${loc}/${redirectInfo.section}/${redirectInfo.newSlug}`);
    }

    // Audit indexation 2026-05-15 P0-7 — soft-410 si Article archived/draft.
    // Tombstone signal `<meta robots noindex,nofollow>` permet à Google de
    // déréférencer en ~24h (vs ~6 mois en 404 silent). IndexNow URL_DELETED
    // ping déjà envoyé par archiveArticle()/deleteArticle() côté server action.
    if (isFr) {
      const tombstone = await findArticleTombstone(slug);
      if (tombstone) {
        return (
          <Tombstone
            title={tombstone.title}
            reason={tombstone.reason}
            backHref="/blog"
            backLabel="Voir tous les articles"
          />
        );
      }
    }
    notFound();
  }

  // Route-aware canonical (2026-06-17) — un guide (slug `guide-`/`guide_`) est la
  // page canonique sous /guides/[slug] (cf. isGuideArticle). loadBlogArticleForView
  // sert pourtant N'IMPORTE quel Article par slug → sans ce redirect, le même guide
  // est indexable sous /blog/guide-x ET /guides/guide-x (URL dupliquée). 308 vers
  // la canonique /guides. Miroir de resolveArticleRoute (condition slug).
  if (slug.startsWith("guide-") || slug.startsWith("guide_")) {
    permanentRedirect(`/${loc}/guides/${slug}`);
  }

  // Séparation Actualités (2026-07-01) — une actualité (`isNews=true`) est
  // canonique sous /actualites/[slug]. loadBlogArticleForView sert pourtant
  // N'IMPORTE quel Article par slug → sans ce redirect, la même news est
  // indexable sous /blog/x ET /actualites/x (URL dupliquée). 308 vers la
  // canonique /actualites. Miroir du redirect guides ci-dessus.
  if (view.isNews) {
    permanentRedirect(`/${loc}/actualites/${slug}`);
  }

  // Audit B (2026-11-26) — mots du TEXTE, pas du HTML (balises et attributs gonflaient le total).
  const wordCount = compterMotsTexte(view.body);

  // 🔴 GEO-071 (audit GEO/AEO 2026-08-14) — la VRAIE date de vérification des
  // sources, ou `null`.
  //
  // Ces deux blocs affichaient jusqu'ici `view.updatedAt` sous l'étiquette
  // « Dernière vérification » : on affirmait au lecteur et aux moteurs que les
  // sources avaient été contrôlées ce jour-là, alors que personne ne les avait
  // ouvertes. `ArticleTransparencyBlock` documentait pourtant l'inverse dans son
  // propre en-tête — « alimenté par la donnée DB réelle, jamais inventée ». La
  // garantie était écrite dans le composant et rompue au point d'appel.
  //
  // La donnée existe : `ExternalReference.lastVerifiedAt`, écrite par
  // `persist-citations.ts`, mais lue par personne. On prend la PLUS RÉCENTE des
  // citations de l'article — dire « vérifié le » sur la plus ancienne serait
  // sous-estimer, sur une moyenne serait inventer.
  //
  // `null` si aucune citation n'a jamais été vérifiée : les deux blocs
  // disparaissent alors, ce qui est le comportement documenté (« pas de date =
  // pas de bloc »). Une absence est honnête ; une date fabriquée ne l'est pas.
  const datesVerifiees = view.citations
    .map((c) => c.lastVerifiedAt)
    .filter((d): d is Date => d instanceof Date);
  const sourcesVerifiees =
    datesVerifiees.length > 0
      ? new Date(Math.max(...datesVerifiees.map((d) => d.getTime())))
      : null;
  // VIS-01 — Les articles DB stockent du bodyHtml (sortie content-gen) ; les
  // articles FS legacy stockent de la prose brute. On rend le HTML sanitisé pour
  // les DB (avec ancres h2 via buildToc) et on garde parseBody pour les FS.
  const isDbHtml = view.source === "db";
  // P1-4 (audit content-gen 2026-06-15) — La byline des articles générés (source
  // "db", persona éditoriale IA "Manon") pointait vers /blog/auteur/<slug> qui
  // renvoie notFound() pour les personas (PERSONA_AUTHOR_SLUGS) → lien interne 404
  // sur ~tous les articles générés. La vraie page persona vit sous /equipe/<slug>
  // (DB-driven, buildPersonManonJsonLd), cohérent avec AuthorByline JSON-LD.
  // Les articles FS legacy (auteurs humains, ex. "will") gardent /blog/auteur/<slug>.
  // 02/12/2026 — décision de Williams : les articles générés sont signés par lui (plus par
  // la persona). La signature renvoie à sa fiche `/equipe/williams`.
  const authorSlug = slugAuteurArticle(view.author);
  const authorHref = isDbHtml ? AUTEUR_ARTICLE.chemin : `/blog/auteur/${authorSlug}`;
  // Audit B (2026-11-26) — un seul bloc « Sources » : la section du corps tombe quand
  // les citations en base alimentent « Sources & méthodologie ». Avant `buildToc`,
  // pour que le H2 parasite quitte aussi le sommaire.
  const dbBody = isDbHtml
    ? buildToc(
        unSeulBlocSources(
          franciserAlts(sansDocumentsInternes(sanitizeContentGenHtml(view.body)), view.title),
          aDesSourcesAffichables(view.citations),
        ),
      )
    : null;
  // Chapô : excerpt, sinon meta-description (stock publié avant le correctif du worker).
  const chapo = chapoDeRepli(view.excerpt, view.metaDescription);
  // H3 — body DB avec tokens prix résolus (no-op si aucun token).
  // AUDIT 2026-07-21 — `collapsePriceProseDuplicates` recolle « commence à
  // À partir de … » (le mode `range` porte sa propre amorce). Défaut
  // PRÉEXISTANT ici : le corps résolvait déjà les tokens, donc la collision
  // était visible en clair sur le site avant même le correctif FAQ.
  // GEO-079/081 — `prefixerLiensInternes` en DERNIER : les liens internes des
  // corps persistés sont écrits sans préfixe de langue et provoquent chacun une
  // redirection (parfois deux). On réécrit au rendu, ce qui couvre tout le stock
  // déjà publié sans reprise de base. Aucun coût client : ce code ne quitte pas
  // le serveur.
  const dbBodyHtml = dbBody
    ? prefixerLiensInternes(collapsePriceProseDuplicates(resolvePriceTokens(dbBody.html, loc)), loc)
    : null;
  // P3 QW — TOC Featured Snippets : ancres alignées sur les id réellement injectés
  // (VIS-04, fini les ancres mortes). DB → toc de buildToc ; FS → extractTocItems.
  const tocItems: TocItem[] = dbBody
    ? dbBody.toc.map((h) => ({ anchor: h.id, title: h.text, level: 2 as const }))
    : wordCount > 1500
      ? extractTocItems(view.body)
      : [];
  const pageUrl = `${SITE_URL}/${loc}/blog/${slug}`;
  // P1.5 QW-1 — AI Act art. 50 (deadline 2026-08-02) : flag machine-readable
  // obligatoire sur tout contenu IA-assisté. `buildArticleJsonLd` (seo.ts générique)
  // n'émet pas `aiGenerated` — spread explicite ici pour les articles DB (Manon)
  // et FS (auteur humain : flag reste vrai car pipeline IA-assisté).
  // VIS-08/09 — URL absolue de l'image hero pour le JSON-LD (image ImageObject).
  // F122 : une photo Unsplash sans crédit complet n'est pas montrée (illustration de rubrique).
  const photoHeroOk =
    !!view.featuredImage &&
    (!estUrlPhotoUnsplash(view.featuredImage) ||
      photoAffichable(view.featuredImage, {
        nom: view.photographerName,
        url: view.photographerUrl,
      }));
  const imageJsonLd = champsImageJsonLd({
    src: view.featuredImage,
    alt: view.featuredImageAlt,
    titre: view.title,
    locale: loc,
    photographerName: view.photographerName,
    photographerUrl: view.photographerUrl,
    siteUrl: SITE_URL,
  });

  // VIS-09 — Articles DB (content-gen, auteur Manon) → factory BlogPosting
  // (`@type` correct + author @id résolu par le nœud Person + AI Act riche +
  // image hero). Articles FS legacy (auteur humain réel) → helper générique
  // avec le vrai auteur (NE PAS attribuer à Manon).
  const noeudArticle = isDbHtml
    ? buildBlogPostingEquipeJsonLd({
        title: view.title,
        // 🔴 GEO-044 (audit GEO/AEO 2026-08-14) — `view.excerpt` est VIDE sur les
        // 126 articles : le worker de publication ne l'écrit jamais. Le JSON-LD
        // servait donc `"description": ""` — mesuré en production le 2026-08-16.
        // Un `BlogPosting` sans description prive les moteurs de réponse du seul
        // résumé structuré qu'ils peuvent citer sans lire la page entière.
        //
        // On réutilise EXACTEMENT le calcul de la balise `<meta name="description">`
        // de la même page (`generateMetadata`, l.114) : même helper, mêmes replis
        // (metaDescription → excerpt → directAnswer). Deux descriptions calculées
        // différemment sur une même page finiraient par diverger, et c'est
        // précisément ce genre d'écart que l'audit relève ailleurs.
        //
        // Corriger le worker ne réparerait que les articles FUTURS ; ce repli au
        // rendu couvre aussi les 126 déjà publiés, sans backfill.
        description: ensureArticleMetaDescription(view.metaDescription ?? view.excerpt, {
          excerpt: view.excerpt,
          directAnswer: view.directAnswer,
        }),
        slug,
        locale: loc,
        publishedAt: view.publishedAt,
        updatedAt: view.updatedAt ?? view.publishedAt,
        urlSegment: "blog",
        wordCount,
        // Auteur : Williams Jullin (Person, URL de sa fiche, sameAs LinkedIn), plus la persona.
        auteur: auteurArticleJsonLd(loc),
        ...(imageJsonLd
          ? {
              ...imageJsonLd,
              ...(view.featuredImageWidth && view.featuredImageHeight
                ? { imageWidth: view.featuredImageWidth, imageHeight: view.featuredImageHeight }
                : {}),
            }
          : // Article sans photo (tous les nouveaux) : illustration de rubrique en 16:9, 4:3 et 1:1.
            { imagesJsonLd: imagesJsonLdIllustration(view.categorySlug, SITE_URL) }),
        ...(view.tags.length > 0 ? { tags: [...view.tags] } : {}),
        ...(view.category ? { section: view.category } : {}),
        ...(view.citations.length > 0
          ? {
              citations: view.citations.map((c) => ({ url: c.url, title: c.name })),
              isBasedOn: view.citations.map((c) => ({ url: c.url, name: c.name })),
            }
          : {}),
      })
    : {
        ...buildArticleJsonLd({
          locale: loc,
          path: `/blog/${slug}`,
          headline: view.title,
          description: view.excerpt,
          datePublished: view.publishedAt,
          dateModified: view.updatedAt ?? view.publishedAt,
          articleBody: view.body,
          authorName: view.author,
          authorSlug: view.author.toLowerCase(),
          keywords: view.tags,
          articleSection: view.category,
          wordCount,
          ...(view.citations.length > 0 ? { isBasedOn: view.citations } : {}),
        }),
        speakable: buildSpeakableSpecification({
          selectors: [".tldr-answer", '[data-aeo="tldr"]', ".faq-answer", '[data-aeo="answer"]'],
        }),
      };
  // GEO-F — éditeur explicite (même `@id` que l'Organization du site) et auteur Person.
  const articleJsonLd = avecEditeurEtAuteur(noeudArticle, view.author, loc);

  // 02/12/2026 — plus de nœud Person de la persona ni de byline persona : l'auteur est émis en
  // ligne dans le BlogPosting (`auteur`) et la signature visible est celle de Williams Jullin.

  // Breadcrumb : inclut le niveau catégorie quand il est connu (maillage
  // article → hub catégorie, hiérarchie alignée — audit nav 2026-06-24).
  // Anti-404 (2026-07-11) : ne lier le fil d'Ariane vers le hub catégorie que si
  // le slug est réellement rendable (cf. getRenderableBlogCategorySlugs). Un article
  // rattaché à une catégorie seed hors-SSOT (blog-strategie/cas-usage/roi…) garde le
  // label mais sans lien 404.
  const breadcrumbItems = [
    { href: "/blog", label: "Blog" },
    ...(view.categorySlug && isRenderableBlogCategorySlug(view.categorySlug)
      ? [{ href: `/blog/categorie/${view.categorySlug}`, label: view.category }]
      : []),
    { href: `/blog/${slug}`, label: view.title },
  ];

  const titleParts = splitTitleEm(view.title);
  // VIS-01 — parseBody UNIQUEMENT pour les articles FS legacy (prose brute).
  const blocks = isDbHtml ? null : parseBody(view.body);

  // TL;DR Canonical Answer (audit AEO/GEO 2026-05-15 § 3.5).
  // VIS-03 — Préfère le directAnswer généré (snippet 0) ; fallback excerpt/body.
  // H3 — tokens prix résolus (no-op si aucun).
  const rawTldr =
    view.directAnswer ??
    deriveTldr(view.excerpt === view.metaDescription ? null : view.excerpt, view.body);
  const tldrText = rawTldr ? collapsePriceProseDuplicates(resolvePriceTokens(rawTldr, loc)) : null;
  // La réponse directe est déjà le premier <p> du corps (garantirReponseSousH1) : pas de doublon.
  // essentiel / tldr restent alimentés par tldrText ; seul AnswerCard est masqué.
  const reponseDansCorps = isDbHtml && reponseDejaDansCorps(view.body, view.directAnswer, tldrText);

  // V-14 sprint UX 2026-05-22 — Articles connexes : DB+FS merge via helper.
  // Auparavant FS uniquement (3 articles hardcodés) → maintenant inclut articles
  // DB publiés. Toujours tier-1 only (anti-doorway HCU). 4 max suggestion.
  const related = await findRelatedArticles({
    currentSlug: slug,
    currentCategory: view.category,
    // Audit maillage 2026-07-03 — titre courant → tri par pertinence (recouvrement
    // de mots-clés), plus fiable que la catégorie souvent « Cas d'usage ».
    currentTitle: view.title,
    locale: loc,
    limit: 4,
  });

  // Refonte templates 2026-06-22 — maillage séquentiel (précédent/suivant) +
  // People Also Ask (vraies questions issues des FAQ d'autres articles).
  const [adjacent, peopleAlsoAsk] = await Promise.all([
    loadAdjacentArticles(slug, loc, view.categorySlug),
    loadPeopleAlsoAsk(slug, loc),
  ]);
  const themeEncart = themeDeCategorieBlog(view.categorySlug);

  // Maillage ville (2026-06-21) — lien RETOUR article → page locale, si l'article
  // est ancré sur une ville indexable. Complète le maillage bidirectionnel (la
  // page ville liste déjà ses articles). `getVille` donne region + nom.
  const anchorVille = view.villeSlug ? getVille(view.villeSlug) : undefined;
  const anchorVilleHref =
    anchorVille && anchorVille.copy
      ? `/implantations/${anchorVille.region}/${anchorVille.slug}`
      : null;

  // Audit 2026-12 — FAQ du corps et `faqJson` : UN SEUL FAQPage par page, qui réunit les
  // questions du corps et celles de `faqJson` que le corps ne contient pas (aucune question
  // inventée : seulement ce que la page montre). `ArticleFaq` n'affiche que les restantes et
  // n'émet son propre FAQPage que si le corps n'a aucune FAQ.
  const { restantes: faqItemsAffiches, jsonLd: faqCorpsJsonLd } = faqPageUnique(
    view.faqItems,
    dbBodyHtml,
    view.updatedAt ?? view.publishedAt,
  );
  const faqJsonLdParLaPage = faqCorpsJsonLd !== null;

  // Refonte 2027 : nouvelle présentation des articles de la base (corps HTML du générateur, jamais modifié).
  // Les articles de fichier gardent l'ancien rendu. Mêmes données, mêmes JSON-LD que le rendu d'avant.
  if (dbBodyHtml !== null && (await pageNouvelle("blog-article", locale))) {
    const { CorpsArticle2027 } = await import("../_v2027/CorpsArticle");
    const { lienVilleComplement } = await import("../_v2027/href-ville");
    const {
      auteurArticle2027,
      photoArticle2027,
      gabarit2027: choisirGabarit2027,
    } = await import("../_v2027/rendu-commun");
    // Gabarit (C30) : derrière le même drapeau que le bloc des gabarits ; éteint, aucune requête
    // et rendu identique à avant.
    let gabarit2027: GabaritArticle | undefined;
    let jsonLdGabarit2027: Array<Record<string, unknown>> = [];
    if (gabaritsV2Actifs()) {
      const { jsonLdDuGabarit2027 } = await import("../_v2027/gabarit-presentation");
      gabarit2027 = choisirGabarit2027(await chargerJobGabarit(view), dbBodyHtml, view.title);
      jsonLdGabarit2027 = jsonLdDuGabarit2027(gabarit2027, {
        html: dbBodyHtml,
        titre: view.title,
        pageUrl,
        categorySlug: view.categorySlug,
      });
    }
    return (
      <CorpsArticle2027
        {...(gabarit2027 ? { gabarit: gabarit2027, jsonLdGabarit: jsonLdGabarit2027 } : {})}
        titre={view.title}
        chapo={chapo}
        categorySlug={view.categorySlug}
        categorie={view.category}
        publieLe={view.publishedAt}
        majLe={view.updatedAt}
        lecture={view.readingTime}
        auteur={auteurArticle2027(loc)}
        html={dbBodyHtml}
        sommaire={tocItems.map((t) => ({ anchor: t.anchor, title: t.title }))}
        essentiel={tldrText}
        slug={slug}
        faqItems={itemsPourJsonLd(faqItemsAffiches)}
        faqSansJsonLd={faqJsonLdParLaPage}
        photo={photoArticle2027(view, loc)}
        jsonLd={[articleJsonLd, ...(faqCorpsJsonLd ? [faqCorpsJsonLd] : [])]}
        fil={[
          { nom: "Accueil", href: "/" },
          ...breadcrumbItems.map((b) => ({ nom: b.label, href: b.href })),
        ]}
        sources={view.citations}
        sourcesVerifiees={sourcesVerifiees}
        voisins={{ prev: adjacent.prev, next: adjacent.next }}
        lies={related.slice(0, 3).map((r) => ({
          slug: r.slug,
          titre: r.title,
          chapo: r.excerpt,
          publieLe: r.publishedAt,
          lecture: r.readingTime,
          categorySlug: r.categorySlug ?? null,
          // F148 (D3) : photo PROPRE à l'article lié (crédit complet exigé), sinon l'illustration de sa rubrique.
          photo:
            r.imageUrl &&
            photoAffichable(r.imageUrl, { nom: r.photographerName, url: r.photographerUrl })
              ? {
                  src: r.imageUrl,
                  alt: altImageArticle(r.imageAlt, r.title, "fr"),
                  credit: (r.photographerName ?? "").trim(),
                }
              : undefined,
          route: segmentForArticleType(r.type ?? "blog") as "blog" | "actualites" | "guides",
        }))}
        markdown={
          paliersIndexable(view.tier)
            ? { href: `/api/markdown/blog/${slug}`, title: `${view.title} (markdown)` }
            : null
        }
        complements={{
          keyTakeaway: view.keyTakeaway,
          citation: <ArticleExpertQuote quote={view.expertQuote} locale={loc} />,
          ville:
            anchorVilleHref && anchorVille
              ? lienVilleComplement(
                  {
                    region: anchorVille.region,
                    slug: anchorVille.slug,
                    nom: anchorVille.nameFr,
                  },
                  slug,
                )
              : null,
          infographies: <InfographiesDeLaPage chemin={`/fr/blog/${slug}`} locale={loc} />,
          questions: <ArticlePeopleAlsoAsk items={peopleAlsoAsk} locale={loc} />,
        }}
        liensCommerciaux={<LiensCommerciaux contexte="article" slug={slug} depuis="article" />}
        fin={
          <>
            {themeEncart ? <EncartEnVideo theme={themeEncart} /> : null}
            <ArticleShareBar url={pageUrl} title={view.title} locale={loc} />
            <QualiopiContentBadge locale={loc} />
            <ArticleNewsletterInline locale={loc} source="blog-fin-article" />
          </>
        }
      />
    );
  }

  // Gabarits d'articles (PR S1) — interrupteur BLOG_GABARITS_V2 : éteint, ce bloc
  // n'est jamais exécuté (aucune requête ; les modules V2, sans effet de bord, restent importés) et le JSX
  // ci-dessous reste celui d'avant, à l'octet près.
  if (gabaritsV2Actifs()) {
    const jobGabarit = await chargerJobGabarit(view);
    return (
      <ArticleGabarit
        gabarit={gabaritPourJob(jobGabarit, dbBodyHtml ?? view.body, view.title)}
        view={{
          ...view,
          faqItems: faqItemsAffiches,
          // Sans photo (tous les nouveaux articles) : illustration de rubrique, alt en français.
          ...(view.featuredImage
            ? { featuredImageAlt: altImageArticle(view.featuredImageAlt, view.title, loc) }
            : {
                featuredImage: urlIllustrationArticle(view.categorySlug),
                featuredImageAlt: altIllustrationParCategorie(view.categorySlug),
              }),
        }}
        locale={loc}
        html={dbBodyHtml}
        blocs={blocks}
        tocItems={tocItems}
        pageUrl={pageUrl}
        faqJsonLdParLaPage={faqJsonLdParLaPage}
        chapo={chapo || null}
        titre={{ lead: titleParts.lead, em: titleParts.em }}
        tldr={tldrText}
        filAriane={breadcrumbItems}
        auteurHref={authorHref}
        bylineAuteur={bylineAuteurArticle(loc)}
        emettreJsonLdAuteur={!isDbHtml}
        sourcesVerifiees={sourcesVerifiees}
        villeAncree={
          anchorVilleHref && anchorVille ? { href: anchorVilleHref, nom: anchorVille.nameFr } : null
        }
        precedentSuivant={{ prev: adjacent.prev, next: adjacent.next }}
        questionsAssociees={peopleAlsoAsk}
        suggestions={related.map((r) => ({
          href: `/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
          title: r.title,
          excerpt: r.excerpt,
          publishedAt: r.publishedAt,
          readingTime: r.readingTime,
          ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
          ...(r.imageAlt ? { imageAlt: r.imageAlt } : {}),
          ...(r.photographerName ? { photographerName: r.photographerName } : {}),
          ...(r.photographerUrl ? { photographerUrl: r.photographerUrl } : {}),
          ...(r.categorySlug ? { categorySlug: r.categorySlug } : {}),
        }))}
        themeEncart={themeEncart}
        infographies={<InfographiesDeLaPage chemin={`/fr/blog/${slug}`} locale={loc} />}
        jsonLd={[articleJsonLd, ...(faqCorpsJsonLd ? [faqCorpsJsonLd] : [])]}
      />
    );
  }

  return (
    <>
      {/* Refonte templates 2026-06-22 (Chantier 2b) — barre de progression de
          lecture (CSS scroll-driven, 0 JS, dégrade proprement via @supports). */}
      <div className="reading-progress" aria-hidden="true" />

      {/* P1-17 — alternate format markdown brut pour LLM ingestion. */}
      {paliersIndexable(view.tier) ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={`/api/markdown/blog/${slug}`}
          title={`${view.title} (markdown)`}
        />
      ) : null}
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      <Section
        titleAs="h1"
        eyebrow={view.category}
        title={titleParts.lead}
        titleEm={titleParts.em}
        description={chapo || undefined}
        // P2-3 — Photo hero À DROITE du titre (Will 2026-06-24 : « pas sous le
        // héro »). LCP critique → priority. Ratio 4/3 réservé (CLS = 0). Rendue
        // uniquement si Article.featuredImage existe (articles FS → décoration SVG).
        media={
          !photoHeroOk ? (
            // Nouvel article : illustration de rubrique (PNG 1200 × 675 déjà dimensionné, en cache).
            <figure className="m-0">
              <div className="border-border/60 shadow-card relative aspect-[16/9] w-full overflow-hidden rounded-2xl border">
                <Image
                  src={urlIllustrationArticle(view.categorySlug)}
                  alt={altIllustrationParCategorie(view.categorySlug)}
                  fill
                  priority
                  unoptimized
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="object-cover"
                />
              </div>
            </figure>
          ) : view.featuredImage ? (
            <figure className="m-0">
              <div className="border-border/60 shadow-card relative aspect-[16/9] w-full overflow-hidden rounded-2xl border">
                <Image
                  src={
                    estUrlPhotoUnsplash(view.featuredImage)
                      ? urlUnsplashLargeur(view.featuredImage as string, 1200)
                      : (view.featuredImage as string)
                  }
                  alt={altImageArticle(view.featuredImageAlt, view.title, loc)}
                  fill
                  priority
                  unoptimized={estUrlPhotoUnsplash(view.featuredImage)}
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="object-cover"
                />
              </div>
              <UnsplashCredit
                photographerName={view.photographerName}
                photographerUrl={view.photographerUrl}
              />
            </figure>
          ) : undefined
        }
      >
        <Container className="text-fg-muted mt-8 flex flex-wrap items-center gap-3 text-sm">
          <Badge variant="neutral">{view.category}</Badge>
          <Link
            href={authorHref as never}
            className="hover:text-terracotta-deep focus-visible:ring-terracotta rounded-sm font-medium transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {isFr ? "Par" : "By"} {view.author}
          </Link>
          <span aria-hidden="true">·</span>
          <time dateTime={view.publishedAt} className="tabular-nums">
            {isFr ? "Publié le" : "Published"} {dateLisible(view.publishedAt, loc)}
          </time>
          <span aria-hidden="true">·</span>
          <span>{view.readingTime}</span>
        </Container>
        {/* City Domination 2026-05-18 P1-22 (audit cross-cut 14 EEAT) —
            "Dernière révision" banner visible. Toujours affiché (publishedAt
            par défaut si pas d'updatedAt). Signal freshness EEAT pour Google +
            LLMs (Article.dateModified JSON-LD déjà émis côté schema). Cohérent
            avec doctrine cite-friendly 2026. */}
        <Container className="mt-4 max-w-3xl">
          <div className="border-border bg-sand-50 text-fg-muted flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
            <svg
              aria-hidden="true"
              className="text-terracotta-deep h-4 w-4 shrink-0"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.477-9.817a.75.75 0 0 1 1.053-.143Z"
                clipRule="evenodd"
              />
            </svg>
            <span>
              {isFr ? "Mis à jour le " : "Updated "}
              <time dateTime={view.updatedAt ?? view.publishedAt} className="tabular-nums">
                {dateLisible(view.updatedAt ?? view.publishedAt, loc)}
              </time>
            </span>
          </div>
        </Container>
        {/* AuthorByline E-E-A-T déplacée EN BAS de l'article (Will 2026-06-25 :
            « le portrait de Manon serait mieux en bas »). Voir après </article>. */}
      </Section>

      {/* Photo hero déplacée DANS le <Section spacing="compact"> ci-dessus (colonne droite, prop
          `media`) — Will 2026-06-24 « image à droite, pas sous le héro ». */}

      {/* Layout 2 colonnes (Will 2026-06-25) : rail SOMMAIRE sticky à GAUCHE +
          colonne de lecture à droite. Mobile-first : sous lg, une seule colonne
          (le <details> Sommaire de ArticleTOC s'empile en haut, le rail desktop
          est masqué). align-items par défaut (stretch) → la cellule gauche fait
          la hauteur du contenu, ce qui permet au nav `lg:sticky` de coller. */}
      <Container
        className={
          tocItems.length >= 2 ? "lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12" : ""
        }
      >
        <div className="lg:col-start-1 lg:row-start-1">
          {tocItems.length >= 2 ? (
            <ArticleTOC items={tocItems} pageUrl={pageUrl} locale={loc} />
          ) : null}
        </div>

        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          {tldrText && !reponseDansCorps ? (
            <Section spacing="compact">
              <Container className="max-w-3xl">
                <AnswerCard locale={loc}>{tldrText}</AnswerCard>
              </Container>
            </Section>
          ) : null}

          {/* Encadré « Point clé » (distinct de la Réponse rapide). */}
          <ArticleKeyTakeaway text={view.keyTakeaway} locale={loc} />

          {/* A11y — <article> sémantique (contenu éditorial). Le landmark main et la
          cible du skip-link sont portés par <main id="main"> du layout :
          NE PAS ajouter role="main"/id ici (doublerait le landmark). */}
          <article>
            <Section spacing="compact">
              <Container className="text-fg max-w-[52rem] space-y-6 text-lg leading-relaxed">
                {dbBodyHtml ? (
                  // VIS-01 — Article DB : bodyHtml sanitisé (whitelist content-gen,
                  // anti-XSS) rendu en vrai HTML (titres, liens, listes), + ancres h2.
                  // H3 — tokens prix résolus.
                  <div
                    className="prose prose-axionia max-w-none"
                    dangerouslySetInnerHTML={{ __html: dbBodyHtml }}
                  />
                ) : (
                  blocks!.map((block, idx) => {
                    if (block.kind === "ol") {
                      return (
                        <ol
                          key={`b-${idx}`}
                          className="text-fg marker:text-terracotta list-decimal space-y-3 pl-6 marker:font-semibold"
                        >
                          {block.items.map((it, j) => (
                            <li key={`i-${j}`} className="pl-1">
                              {it}
                            </li>
                          ))}
                        </ol>
                      );
                    }
                    return <p key={`b-${idx}`}>{block.text}</p>;
                  })
                )}
              </Container>
            </Section>
          </article>

          {/* Badge Qualiopi (contenus) — Will 2026-07-04 : certification affichée
          en clôture d'article, NON gatée. Logo + mention « Actions de formation »,
          sans n° (non renseigné), sans CPF (non habilité). */}
          <Section spacing="compact">
            <Container className="max-w-[52rem]">
              <QualiopiContentBadge locale={loc} />
            </Container>
          </Section>

          {/* Carte auteur E-E-A-T déplacée EN BAS (Will 2026-06-25) — clôt l'article
          juste après le corps, pattern éditorial standard (bio auteur en fin). */}
          <Section spacing="compact">
            <Container className="max-w-[52rem]">
              <AuthorByline
                authorName={view.author}
                authorSlug={authorSlug}
                {...(isDbHtml
                  ? {
                      authorLinkedinUrl: FOUNDER.linkedin,
                      authorAvatarUrl: WILLIAMS_PHOTO,
                      authorBio: loc === "fr" ? FOUNDER.jobTitleFr : FOUNDER.jobTitleEn,
                    }
                  : {})}
                publishedAt={view.publishedAt ? new Date(view.publishedAt) : null}
                emitJsonLd={!isDbHtml}
                locale={loc}
              />
            </Container>
          </Section>

          {/* Refonte templates 2026-06-22 (Chantier 2b) — barre de partage + copier
          le lien. URL absolue (pageUrl) pour X/LinkedIn/mailto. Server, l'îlot
          clipboard est isolé dans CopyLinkButton ("use client"). */}
          <ArticleShareBar url={pageUrl} title={view.title} locale={loc} />

          {/* Chantier templates 2026-06-21 — citation d'expert nommé (levier AEO
          le plus fort), rendue seulement si une vraie citation est renseignée. */}
          <ArticleExpertQuote quote={view.expertQuote} locale={loc} />

          {/* Chantier templates 2026-06-21 — FAQ + FAQPage JSON-LD. La donnée
          (Article.faqJson) était déjà écrite par les generators mais jamais
          rendue. Accordéon natif (0 JS), Speakable via data-faq-q/data-faq-a. */}
          <ArticleFaq
            items={faqItemsAffiches}
            sansJsonLd={faqJsonLdParLaPage}
            locale={loc}
            dateModified={view.updatedAt ?? view.publishedAt}
          />

          {/* Chantier templates 2026-06-21 — Sources & méthodologie visibles
          (view.citations était émis JSON-LD only). Liens nofollow + date. */}
          <ArticleSources
            items={view.citations}
            locale={loc}
            lastVerified={sourcesVerifiees ? sourcesVerifiees.toISOString().slice(0, 10) : null}
          />

          {/* Refonte templates 2026-06-22 (Chantier 2b) — bloc de transparence
          E-E-A-T : dernière vérification + cycle de mise à jour (signal de
          fraîcheur Google/IA). Cycle aligné sur la doctrine de re-publication. */}
          <ArticleTransparencyBlock
            lastVerified={sourcesVerifiees}
            updateCycleDays={90}
            locale={loc}
          />

          {/* Maillage ville (2026-06-21) — lien retour vers la page locale. */}
          {anchorVilleHref ? (
            <Section spacing="compact">
              <Container className="max-w-3xl">
                <p className="text-fg-muted text-sm">
                  {isFr ? "Cet article concerne " : "This article covers "}
                  <Link
                    href={anchorVilleHref as never}
                    className="text-primary font-medium hover:underline"
                  >
                    {isFr ? `l'IA à ${anchorVille?.nameFr}` : `AI in ${anchorVille?.nameFr}`}
                  </Link>
                  {isFr ? " — voir la page locale." : " — see the local page."}
                </p>
              </Container>
            </Section>
          ) : null}

          <Section spacing="compact">
            <Container className="max-w-3xl">
              <AiContentDisclaimer locale={loc} />
            </Container>
          </Section>

          {/* Refonte templates 2026-06-22 — People Also Ask (vraies questions
              d'autres articles, distinct de « articles connexes »). */}
          <ArticlePeopleAlsoAsk items={peopleAlsoAsk} locale={loc} />
        </div>
      </Container>

      {/* Infographies reçues pour cet article — ancien rendu : sous le corps (sources, FAQ, transparence),
          hors de la colonne de lecture, avant les articles connexes. */}
      <InfographiesDeLaPage chemin={`/fr/blog/${slug}`} locale={loc} />

      <SuggestedContent
        variant="articles"
        items={related.map((r) => ({
          // Route par type (audit maillage 2026-07-03) : un guide connexe doit
          // pointer /guides/… et non /blog/guide-x (308). Défaut sûr = blog.
          href: `/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
          title: r.title,
          excerpt: r.excerpt,
          publishedAt: r.publishedAt,
          readingTime: r.readingTime,
          ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
          ...(r.imageAlt ? { imageAlt: r.imageAlt } : {}),
          ...(r.photographerName ? { photographerName: r.photographerName } : {}),
          ...(r.photographerUrl ? { photographerUrl: r.photographerUrl } : {}),
          ...(r.categorySlug ? { categorySlug: r.categorySlug } : {}),
        }))}
        eyebrow={isFr ? "Articles connexes" : "Related articles"}
        title={isFr ? "À lire aussi" : "Read next"}
        tone="sand"
        emitJsonLd
      />

      {/* Refonte templates 2026-06-22 — article précédent / suivant (série). */}
      <ArticlePrevNext prev={adjacent.prev} next={adjacent.next} locale={loc} />

      {/* Encart « En vidéo » (ADR 0070) : thème déduit de la catégorie ; sans thème ou sans vidéo, rien. */}
      {themeEncart ? <EncartEnVideo theme={themeEncart} /> : null}

      {/* Refonte templates 2026-06-22 — capture newsletter (réutilise l'inscription
          existante du site, double opt-in + Turnstile). */}
      <ArticleNewsletterInline locale={loc} source="blog-fin-article" />

      {isFr ? <LiensCommerciaux contexte="article" slug={slug} depuis="article" /> : null}

      <CtaBlock
        spacing="compact"
        title={isFr ? "Une journée pour passer à l’action" : "One day to get started"}
        description={
          isFr
            ? "La Journée IA identifie, chez vous, les tâches à automatiser en priorité."
            : "The AI Day identifies which of your tasks to automate first."
        }
        cta={
          <Cta href={CHEMIN_JOURNEE_IA} size="lg">
            {isFr ? "Voir la Journée IA" : "See the AI Day"} →
          </Cta>
        }
        tone="dark"
      />

      <JsonLd data={articleJsonLd} />
      {/* NB : le BreadcrumbList JSON-LD (chaîne d'attribution Claude/Perplexity/SGE)
          est émis par <Breadcrumbs> (source unique, avec « Accueil » + niveau
          catégorie). Ne PAS le ré-émettre ici — deux BreadcrumbList au même @id =
          schéma ambigu (audit E2E 2026-06-24). */}
      {faqCorpsJsonLd ? <JsonLd data={faqCorpsJsonLd} /> : null}
    </>
  );
}
