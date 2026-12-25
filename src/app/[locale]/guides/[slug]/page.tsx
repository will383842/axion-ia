/**
 * Route publique guides piliers (Batch 3.A audit 2026-05-15 P0-7).
 *
 * - FR uniquement V1 (doctrine v1.2 — contenus content-gen FR-only).
 * - DB-driven : lit Article par slug via `loadGuideForView` (filtre
 *   templateVariant matchant guide OU slug commençant par `guide-`).
 * - JSON-LD HowTo si steps structurées extraites du body (Batch 3.C livrera
 *   le pipeline 2-step qui produira des steps fiables) ; sinon fallback
 *   Article JSON-LD pour rester indexable + auteur Williams Jullin.
 * - Corps HTML à étapes marquées (issue 4947) : un `HowTo` s'ajoute, à deux étapes ou plus.
 * - Anti-doorway HCU : meta robots dérivé de `Article.indexationTier`.
 * - ISR Next 16 : revalidate=3600 + dynamicParams=true (nouveaux guides
 *   rendus on-demand au premier hit puis cachés 1h).
 */

import { champsImageJsonLd } from "@/lib/images/image-json-ld";
import { franciserAlts } from "@/server/content-gen/blog/transformations";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { paliersIndexable } from "@/lib/seo/markdown-alternate";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect } from "next/navigation";
import { findArticleSlugRedirect } from "@/server/content-gen/slug-history";
import Image from "next/image";
import { findRedirectFromHistory } from "@/lib/knowledge/slug-history";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { JsonLd } from "@/components/marketing/JsonLd";
import { LiensCommerciaux } from "@/components/sections/LiensCommerciaux";
import { AiContentDisclaimer } from "@/components/marketing/AiContentDisclaimer";
import { AnswerCard } from "@/components/marketing/AnswerCard";
import { AuthorByline } from "@/components/knowledge/public/AuthorByline";
import { ArticleTOC, type TocItem } from "@/components/seo/ArticleTOC";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { buildProductMetadata, SITE_URL, titreGuideAvecLibelle } from "@/lib/seo";
import { buildArticleJsonLd, buildHowToJsonLd } from "@/lib/seo-content-gen-factories";
import { auteurArticleJsonLd } from "@/lib/blog/auteur-article";
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { loadGuideForView } from "@/server/content-gen/guides/loader";
import { howToDesEtapesMarquees } from "@/server/content-gen/guides/etapes-marquees";
import { loadPeopleAlsoAsk, loadAdjacentArticlesByType } from "@/server/content-gen/blog/loader";
import { ArticlePeopleAlsoAsk } from "@/components/content-gen/ArticlePeopleAlsoAsk";
import { ArticlePrevNext } from "@/components/content-gen/ArticlePrevNext";
import { ArticleNewsletterInline } from "@/components/content-gen/ArticleNewsletterInline";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { SuggestedContent } from "@/components/suggested/SuggestedContent";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import { ArticleFaq } from "@/components/content-gen/ArticleFaq";
import { unSeulBlocSources } from "@/server/content-gen/shared/sources-et-chapo";
import { ArticleSources, aDesSourcesAffichables } from "@/components/content-gen/ArticleSources";
import { ArticleKeyTakeaway } from "@/components/content-gen/ArticleKeyTakeaway";
import { ArticleExpertQuote } from "@/components/content-gen/ArticleExpertQuote";
import { ArticleShareBar } from "@/components/content-gen/ArticleShareBar";
import { ArticleTransparencyBlock } from "@/components/content-gen/ArticleTransparencyBlock";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import { termesPourTexte } from "@/content/maillage-glossaire";
import { gabaritsV2Actifs } from "@/lib/blog/gabarits-v2";

// ISR pure : `force-dynamic` annule silencieusement `revalidate`. Retiré
// pour rétablir le cache ISR (audit Web Vitals 2026-05-15).
export const revalidate = 3600;
export const dynamicParams = true;

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const guide = await loadGuideForView(slug, locale as Locale);
  if (!guide) return {};

  const meta = await buildProductMetadata({
    locale,
    path: `/guides/${slug}`,
    title: titreGuideAvecLibelle(guide.title),
    description: guide.excerpt || `Guide pratique : ${guide.title}.`,
    ogType: "article", // VIS-05/SEO-05
  });

  // Anti-doorway HCU : robots dérivé du tier (Sprint 14.10 pattern).
  const robotsTier =
    guide.tier === "tier_2_noindex_follow"
      ? { ...meta, robots: { index: false, follow: true } }
      : guide.tier === "tier_3_noindex_nofollow"
        ? { ...meta, robots: { index: false, follow: false } }
        : meta;
  // Version v2027 : mêmes métadonnées (title, description, tier) ; en aperçu seulement, jamais indexée.
  return (await pageNouvelle("guide", locale)) ? avecApercu("guide", robotsTier) : robotsTier;
}

export default async function GuidePiliersPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const guide = await loadGuideForView(slug, locale as Locale);
  if (!guide) {
    // V-10 KB redirect wire 2026-05-22 — 301 vers nouveau slug si entry
    // KnowledgeSlugHistory existe. Préserve link juice après rename KB.
    const hit = await findRedirectFromHistory({
      oldSlug: slug,
      oldLocale: locale as Locale,
      oldType: "guide",
    });
    if (hit?.currentPath) {
      permanentRedirect(hit.currentPath);
    }
    // S1 (404) : un ancien slug d'ARTICLE devenu guide n'est que dans `ArticleSlugHistory`.
    const ancien = await findArticleSlugRedirect(slug, locale as "fr" | "en");
    if (ancien && !(ancien.section === "guides" && ancien.newSlug === slug)) {
      permanentRedirect(`/${locale}/${ancien.section}/${ancien.newSlug}`);
    }
    notFound();
  }
  setRequestLocale(locale);
  if (await pageNouvelle("guide", locale)) {
    const { CorpsGuide2027 } = await import("./_v2027/Corps");
    const corps = <CorpsGuide2027 guide={guide} slug={slug} />;
    const howToEnPlus = howToDesEtapesMarquees(
      { etapes: guide.etapesAffichees, pageUrl: `${SITE_URL}/fr/guides/${slug}`, nom: guide.title },
      "ancreSommaire",
    );
    return howToEnPlus ? (
      <>
        <JsonLd data={howToEnPlus} />
        {corps}
      </>
    ) : (
      corps
    );
  }

  // JSON-LD : HowTo si steps fiables (≥ 2 extraites), sinon Article fallback.
  // Méta-cert 2026-05-15 AGENT 20 P0 — le fallback Article passe désormais par
  // `buildArticleJsonLd` factory pour injecter auteur + disambiguatingDescription
  // + usageInfo + speakable (AI Act EU art. 50 machine-readable).
  // F131 — image, alt et crédit photo : même calcul que le blog.
  const imageGuide = champsImageJsonLd({
    src: guide.featuredImage,
    alt: guide.featuredImageAlt,
    titre: guide.title,
    locale: "fr",
    photographerName: guide.photographerName,
    photographerUrl: guide.photographerUrl,
    siteUrl: SITE_URL,
  });
  const jsonLd = guide.hasStructuredSteps
    ? buildHowToJsonLd({
        name: guide.title,
        description: guide.excerpt || guide.title,
        slug,
        locale: "fr",
        publishedAt: guide.publishedAt,
        updatedAt: guide.updatedAt,
        totalTimeMinutes: guide.readingTimeMinutes,
        steps: guide.steps.map((s) => ({ name: s.name, text: s.text })),
        auteur: auteurArticleJsonLd(),
        ...(imageGuide ?? {}),
      })
    : buildArticleJsonLd({
        title: guide.title,
        description: guide.excerpt,
        slug,
        locale: "fr",
        publishedAt: guide.publishedAt,
        updatedAt: guide.updatedAt,
        urlSegment: "guides",
        auteur: auteurArticleJsonLd(),
        ...(imageGuide ?? {}),
      });

  const howToEnPlus = howToDesEtapesMarquees(
    { etapes: guide.etapesAffichees, pageUrl: `${SITE_URL}/fr/guides/${slug}`, nom: guide.title },
    "ancre",
  );

  // 02/12/2026 — décision de Williams : les guides sont signés par lui. Le JSON-LD porte le
  // Person complet (`auteur`) ; la byline visible n'émet pas de second Person (emitJsonLd={false}).
  const byline = bylineAuteurArticle("fr");
  // Refonte 2026-06-22 — People Also Ask aussi sur /guides (parité maillage avec
  // /blog) : vraies questions issues des FAQ d'autres articles publiés.
  const peopleAlsoAsk = await loadPeopleAlsoAsk(slug, locale as Locale);
  const adjacent = await loadAdjacentArticlesByType(slug, locale as Locale, "guides");

  const breadcrumbItems = [
    { href: "/guides", label: "Guides" },
    { href: `/guides/${slug}`, label: guide.title },
  ];

  // Découpe paragraphes : si on a des steps structurées, on rend en sections.
  // Sinon on splite par double newline pour conserver le rythme original.
  const paragraphs = guide.body.split(/\n{2,}/).filter((p) => p.trim().length > 0);

  // VIS-01 (fix C3 2026-06-15) — `guide.body` provient de `translation.body`
  // (HTML content-gen, cf. guides/loader.ts). Sans steps structurées, l'ancien
  // rendu `<p>{guide.body}</p>` échappait les balises (h2/listes/liens visibles
  // en clair). On rend désormais le HTML sanitisé quand le body EST du HTML ;
  // le fallback paragraphes plats reste pour un éventuel body en prose brute.
  // Détection ciblée sur des balises de contenu RÉELLES (pas `<[a-z]` générique,
  // qui faux-positiverait sur de la prose contenant « <mot> »).
  const guideBodyHtml =
    /<(?:p|h[1-6]|ul|ol|li|a|strong|em|blockquote|table|thead|tbody|tr|td|th|div|br|img|figure|figcaption|pre|code|hr)\b/i.test(
      guide.body,
    )
      ? // Audit B (2026-11-26) — un seul bloc « Sources » (cf. blog/[slug]).
        unSeulBlocSources(
          franciserAlts(sansDocumentsInternes(sanitizeContentGenHtml(guide.body)), guide.title),
          aDesSourcesAffichables(guide.citations),
        )
      : null;

  // Lot 9 audit blog 2026-10-24 : les liens internes des corps persistés sont
  // écrits sans préfixe de langue ; chacun coûtait une redirection au clic. On
  // les réécrit au rendu, comme sur `blog/[slug]` (aucun coût côté client).
  const guideBodyHtmlPrefixe = guideBodyHtml ? prefixerLiensInternes(guideBodyHtml, locale) : null;

  // TOC Featured Snippets P0-4 — généré depuis les steps structurées si
  // disponibles. Chaque step.name devient un h2 dans le rendu, donc une entrée TOC.
  // Chantier templates 2026-06-21 — FIX ancres mortes : l'ancre du sommaire
  // DOIT être identique à l'`id` de la section (`step-${position}`, cf. rendu
  // ci-dessous). Avant : l'ancre était un slug du nom → ne matchait jamais
  // l'id `step-N` → clics du sommaire sans effet. `step-${position}` est unique.
  const tocItems: TocItem[] = guide.hasStructuredSteps
    ? guide.steps.map((s) => ({
        anchor: `step-${s.position}`,
        title: s.name,
        level: 2 as const,
      }))
    : [];
  const pageUrl = `${SITE_URL}/fr/guides/${slug}`;

  // Gabarits v2 (PR M-GU1) : habillage de la page derrière l'interrupteur BLOG_GABARITS_V2,
  // éteint par défaut. Insertion unique : tout le calcul ci-dessus est conservé, le JSON-LD
  // et les metadata restent ceux de la V1. Import dynamique : le JavaScript du gabarit n'est
  // exécuté que derrière la garde ; en revanche webpack rattache sa feuille de style à la
  // route même interrupteur coupé (CSS bornée à [data-gabarit]).
  if (gabaritsV2Actifs()) {
    const { GabaritGuidePilier } =
      await import("@/components/article-v2/gabarits/GabaritGuidePilier");
    const { decouperTitre } = await import("@/components/article-v2/decouper-titre");
    const titreParts = decouperTitre(guide.title);
    const dateLisible = (d: Date) =>
      d.toLocaleDateString("fr-FR", {
        timeZone: "UTC",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    const liees = await findRelatedArticles({
      currentSlug: slug,
      currentTitle: guide.title,
      locale: "fr",
      limit: 4,
    });
    return (
      <GabaritGuidePilier
        locale="fr"
        lienMarkdown={paliersIndexable(guide.tier)}
        slug={slug}
        titreComplet={guide.title}
        titre={{ lead: titreParts.lead, em: titreParts.em }}
        tldr={guide.excerpt || null}
        publieLe={{
          iso: guide.publishedAt.toISOString(),
          lisible: dateLisible(guide.publishedAt),
        }}
        misAJourLe={
          guide.updatedAt.toISOString().slice(0, 10) > guide.publishedAt.toISOString().slice(0, 10)
            ? { iso: guide.updatedAt.toISOString(), lisible: dateLisible(guide.updatedAt) }
            : null
        }
        dateMiseAJourIso={guide.updatedAt.toISOString().slice(0, 10)}
        etapes={guide.hasStructuredSteps ? guide.steps : []}
        html={guideBodyHtmlPrefixe}
        paragraphes={paragraphs}
        tocItems={tocItems}
        photo={{
          src: guide.featuredImage,
          alt: guide.featuredImageAlt,
          photographerName: guide.photographerName,
          photographerUrl: guide.photographerUrl,
        }}
        pointCle={guide.keyTakeaway}
        expertQuote={guide.expertQuote}
        faqItems={guide.faqItems}
        citations={guide.citations}
        pageUrl={pageUrl}
        filAriane={breadcrumbItems}
        bylineAuteur={byline}
        questionsAssociees={peopleAlsoAsk}
        suggestions={liees.map((r) => ({
          href: `/${segmentForArticleType(r.type ?? "blog")}/${r.slug}`,
          title: r.title,
          excerpt: r.excerpt,
          publishedAt: r.publishedAt,
          readingTime: r.readingTime,
          ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
        }))}
        precedentSuivant={{ prev: adjacent.prev, next: adjacent.next }}
        termesLies={termesPourTexte(`${guide.title}\n${guide.body}`)}
        jsonLd={howToEnPlus ? [jsonLd, howToEnPlus] : [jsonLd]}
      />
    );
  }

  return (
    <>
      {/* Refonte templates 2026-06-22 — barre de progression de lecture (CSS, 0 JS). */}
      <div className="reading-progress" aria-hidden="true" />

      {/* P1-17 — alternate format markdown brut pour LLM ingestion (parité /blog). */}
      {paliersIndexable(guide.tier) ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={`/api/markdown/guides/${slug}`}
          title={`${guide.title} (markdown)`}
        />
      ) : null}

      <JsonLd data={jsonLd} />
      {howToEnPlus ? <JsonLd data={howToEnPlus} /> : null}
      {/* BreadcrumbList : émis une seule fois, par <Breadcrumbs> ci-dessous (avec « Accueil »). */}
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      {/* A11y — <article> sémantique (contenu éditorial). Le landmark main et la
          cible du skip-link sont portés par <main id="main"> du layout :
          NE PAS ajouter role="main"/id ici (doublerait le landmark). */}
      <article>
        <Section className="bg-sand">
          {/* Layout 2 colonnes (parité /blog) : rail Sommaire sticky à gauche +
              colonne de lecture à droite. Mobile-first : une seule colonne sous lg
              (le <details> Sommaire de ArticleTOC s'empile en haut). */}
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

            <div className="max-w-[52rem] min-w-0 lg:col-start-2 lg:row-start-1">
              <div className="mb-6 flex items-center gap-3">
                <Badge variant="accent" className="tracking-wide">
                  Guide pilier
                </Badge>
                <span className="text-muted text-sm">
                  {guide.readingTimeMinutes} min de lecture
                </span>
              </div>

              <h1 className="display-editorial text-ink text-4xl md:text-5xl">{guide.title}</h1>

              {/* Réponse rapide (AEO) — remplace l'ancien paragraphe excerpt. */}
              {guide.excerpt ? <AnswerCard locale="fr">{guide.excerpt}</AnswerCard> : null}

              {/* Chantier templates 2026-06-21 — héros Unsplash (avant : aucune
              image sur /guides). LCP priority, ratio 16/9 réservé (CLS=0). */}
              {guide.featuredImage &&
              (!estUrlPhotoUnsplash(guide.featuredImage) ||
                photoAffichable(guide.featuredImage, {
                  nom: guide.photographerName,
                  url: guide.photographerUrl,
                })) ? (
                <div className="mt-8">
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg">
                    <Image
                      src={
                        estUrlPhotoUnsplash(guide.featuredImage)
                          ? urlUnsplashLargeur(guide.featuredImage, 1200)
                          : guide.featuredImage
                      }
                      alt={guide.featuredImageAlt ?? guide.title}
                      fill
                      priority
                      unoptimized={estUrlPhotoUnsplash(guide.featuredImage)}
                      sizes="(max-width: 768px) 100vw, 768px"
                      className="object-cover"
                    />
                  </div>
                  <UnsplashCredit
                    photographerName={guide.photographerName}
                    photographerUrl={guide.photographerUrl}
                  />
                </div>
              ) : null}

              <div className="mt-12 space-y-6">
                {guide.hasStructuredSteps ? (
                  guide.steps.map((step) => (
                    <section
                      key={step.position}
                      aria-labelledby={`step-${step.position}`}
                      className="border-border rounded-lg border bg-white p-6"
                    >
                      <h2
                        id={`step-${step.position}`}
                        className="text-ink text-xl font-semibold md:text-2xl"
                      >
                        <span className="text-terracotta mr-2">{step.position}.</span>
                        {step.name}
                      </h2>
                      <div className="text-ink mt-3 leading-relaxed whitespace-pre-line">
                        {step.text}
                      </div>
                    </section>
                  ))
                ) : guideBodyHtmlPrefixe ? (
                  <div
                    className="prose prose-axionia text-ink max-w-none leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: guideBodyHtmlPrefixe }}
                  />
                ) : (
                  paragraphs.map((p, idx) => (
                    <p key={idx} className="text-ink leading-relaxed">
                      {p.trim()}
                    </p>
                  ))
                )}
              </div>

              {/* AuthorByline déplacée EN BAS (parité /blog). */}
              <AuthorByline
                authorName={byline.nom}
                authorSlug={byline.slug}
                authorLinkedinUrl={byline.linkedinUrl}
                authorAvatarUrl={byline.avatarUrl}
                authorBio={byline.bio}
                publishedAt={guide.publishedAt ? new Date(guide.publishedAt) : null}
                lastReviewedAt={guide.updatedAt ? new Date(guide.updatedAt) : null}
                emitJsonLd={false}
                locale="fr"
              />

              <AiContentDisclaimer locale="fr" className="mt-10" />
            </div>
          </Container>
        </Section>
      </article>

      {/* Chantier templates 2026-06-21 — point clé + citation expert (rendus
          seulement si renseignés). Hors de la section cream pour éviter une
          imbrication de <Section>. */}
      <ArticleKeyTakeaway text={guide.keyTakeaway} locale="fr" />
      <ArticleExpertQuote quote={guide.expertQuote} locale="fr" />

      {/* Refonte templates 2026-06-22 — barre de partage + copier le lien. */}
      <ArticleShareBar url={pageUrl} title={guide.title} locale="fr" />

      {/* Chantier templates 2026-06-21 — FAQ + Sources (briques partagées,
          mêmes composants que /blog). guide.updatedAt = Date → ISO court. */}
      <ArticleFaq
        items={guide.faqItems}
        locale="fr"
        dateModified={guide.updatedAt.toISOString().slice(0, 10)}
      />
      <ArticleSources
        items={guide.citations}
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

      {/* Refonte templates 2026-06-22 — transparence E-E-A-T (fraîcheur). */}
      {/* Cadence de revue par type (audit perfection 2026-06-22) — guides = 60 j. */}
      {/* GEO-071 — la date de l'article n'est PAS une date de verification des
          sources. Meme raison qu'au bloc de sources ci-dessus. */}
      <ArticleTransparencyBlock lastVerified={null} updateCycleDays={60} locale="fr" />

      {/* Refonte 2026-06-22 — People Also Ask (parité /blog). */}
      <ArticlePeopleAlsoAsk items={peopleAlsoAsk} locale="fr" />

      {/* V2-12 : les guides renvoient vers le glossaire (termes lus dans le texte du guide). */}
      <TermesGlossaireLies
        locale={locale}
        termes={termesPourTexte(`${guide.title}\n${guide.body}`)}
      />

      {/* V-14 sprint UX 2026-05-22 — section Articles connexes (auparavant absente sur /guides/[slug] → dead-end + bounce maximal). */}
      <SuggestedContent
        variant="articles"
        items={(
          await findRelatedArticles({
            currentSlug: slug,
            currentTitle: guide.title,
            locale: "fr",
            limit: 4,
          })
        ).map((r) => ({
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
      <ArticlePrevNext prev={adjacent.prev} next={adjacent.next} locale="fr" />

      {/* Refonte 2026-06-22 — newsletter (parité /blog). */}
      <ArticleNewsletterInline locale="fr" source="guides-fin-article" />

      <InfographiesDeLaPage chemin={`/fr/guides/${slug}`} locale={locale} />

      {locale === "fr" ? <LiensCommerciaux contexte="guide" slug={slug} depuis="guide" /> : null}

      <CtaBlock
        title="Besoin d'un accompagnement opérationnel ?"
        description="Axion-IA.com accompagne les TPE, PME, associations et collectivités sur l'audit, l'intervention et l'implémentation IA."
        cta={
          <Cta href="/audit" size="lg">
            Demander un audit
          </Cta>
        }
      />
    </>
  );
}
