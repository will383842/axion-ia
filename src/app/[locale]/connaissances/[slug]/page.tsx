/**
 * Detail `/fr/connaissances/[slug]` — KB V4 publique.
 *
 * P1-18 audit E2E NAV+CTA 2026-05-15 — toute lecture passe par
 * `fetchPublicKbBySlug` qui applique triple filtre strict (status=published
 * + audience=public + confidentiality=public + deletedAt=null + publishedAt
 * <= now + embargo respect). Si slug inconnu OU entry non-publique → 404
 * (jamais de leak draft).
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { HeroBadge } from "@/components/marketing/HeroBadge";
import { Cta } from "@/components/marketing/Cta";
import { ContactBand } from "@/components/sections/ContactBand";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { JsonLd } from "@/components/marketing/JsonLd";
import { AiContentDisclaimer } from "@/components/marketing/AiContentDisclaimer";
import { Link } from "@/i18n/navigation";
import { buildProductMetadata, urlCarteParDefaut } from "@/lib/seo";
import { FOUNDER } from "@/lib/brand";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { buildArticleJsonLd } from "@/lib/seo-content-gen-factories";
import { fetchPublicKbBySlug } from "@/lib/knowledge/public-fetch";
import { findRedirectFromHistory } from "@/lib/knowledge/slug-history";
import { cibleKbFactRetiree } from "@/lib/knowledge/kb-fact-retirees";
import { getServiceForEntrySlug } from "@/lib/knowledge/readers";
import { ServiceOfferBlock } from "@/components/services/ServiceOfferBlock";
import { sanitizeTiptapHtml } from "@/lib/knowledge/tiptap-sanitize";
import { SuggestedContent } from "@/components/suggested/SuggestedContent";
import {
  findRelatedArticles,
  segmentForArticleType,
} from "@/server/content-gen/links/related-articles";
import {
  extractKeyFact,
  extractSources,
  sourcesToCitations,
  buildToc,
} from "@/lib/knowledge/article-enrich";
import { KeyFactCard } from "@/components/knowledge/KeyFactCard";
import { KbSources } from "@/components/knowledge/KbSources";
import { KbToc } from "@/components/knowledge/KbToc";
import { KbRelatedEntries } from "@/components/knowledge/KbRelatedEntries";
import { findRelatedKbEntries } from "@/lib/knowledge/related-entries";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import { descriptionCourte, texteAffichable, titreCourt } from "@/lib/knowledge/visuel-fiche";
import { titreDePage } from "./titre-de-page";

export const revalidate = 3600;
export const dynamicParams = true;

// H4 — fiche cachable. Une route à segment dynamique SANS `generateStaticParams` n'est pas
// rangée en ISR : Next la sert en `no-store`, malgré `revalidate` (docs Next,
// generate-static-params.md : « You must return an empty array … in order to revalidate (ISR)
// paths at runtime »). Le tableau vide ne prérend RIEN au build (aucun appel base : contrat
// des stubs `stub.invalid` intact) ; chaque fiche est rendue à la première visite, puis
// servie en `s-maxage` pendant `revalidate`, puis régénérée en arrière-plan.
export function generateStaticParams(): Array<{ slug: string }> {
  return [];
}

// Libellés FR propres pour le type d'entrée KB (au lieu du slug brut
// "industry_use_case" → "industry use case"). Défaut sobre « Ressource ».
const TYPE_LABEL: Readonly<Record<string, string>> = {
  industry_use_case: "Exemple concret",
  case_study: "Cas concret",
  guide: "Guide",
  comparison: "Comparatif",
  faq: "Question fréquente",
  glossary_term: "Définition",
  tool_review: "Outils",
  automation_recipe: "Automatisation",
  roi_calculator_template: "ROI",
  implementation_playbook: "Méthode",
  secteur_brief: "Secteur",
  dept_brief: "Fonction",
  metier_brief: "Métier",
  competence_boost: "Compétence",
};

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

/** Longueur du `metaTitle` écrit par l'import des faits : `title.slice(0, 70)` (`seed-kb-facts.ts`). */
const META_TITRE_IMPORT = 70;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (locale !== "fr") return { robots: { index: false, follow: false } };
  const entry = await fetchPublicKbBySlug(slug);
  if (!entry) return { robots: { index: false, follow: false } };
  // Balises : titre de 60 caractères au plus, description de 155 au plus, jamais coupés au milieu d'un mot.
  // Le nom de marque est complété AVANT la coupe : « Axion-IA » → « Axion-IA.com » ajoute 4 caractères, et une
  // coupe faite avant ferait dépasser la borne (la fabrique recouperait alors la description sur « , … »).
  // Le `metaTitle` de l'import est le titre coupé net à 70 caractères : on ne repart du titre que dans ce cas précis
  // (longueur exacte de la coupe, et le titre commence par lui). Tout autre `metaTitle` est un choix éditorial.
  const metaTitre = entry.metaTitle?.trim();
  const coupeImport =
    entry.metaTitle?.length === META_TITRE_IMPORT && entry.title.startsWith(entry.metaTitle);
  const titreSource = metaTitre && !coupeImport ? metaTitre : entry.title;
  const meta = await buildProductMetadata({
    locale,
    path: `/connaissances/${slug}`,
    title: titreCourt(texteAffichable(titreSource)),
    description: descriptionCourte(
      texteAffichable(
        entry.metaDescription ??
          entry.excerpt ??
          `Article de la base de connaissances Axion-IA.com : ${titreAffichable(entry.title)}.`,
      ),
    ),
    alternates: { fr: `/connaissances/${slug}`, en: `/connaissances/${slug}` },
    ogType: "article", // VIS-05/SEO-05
    // `article:published_time` / `modified_time`, comme le blog et les actualités : les dates de la
    // fiche, celles du JSON-LD et de la page. Date absente : balise absente, jamais de repli.
    article: {
      ...(entry.publishedAt ? { publishedTime: entry.publishedAt.toISOString() } : {}),
      ...(entry.updatedAt ? { modifiedTime: entry.updatedAt.toISOString() } : {}),
    },
  });
  // Balise `<title>` seule : 60 signes au plus, marque comprise. Le titre de l'aperçu social (OG) ne change pas.
  meta.title = { absolute: titreDePage(titreSource, slug.startsWith("kb-fact-")) };
  // Refonte 2027 : mêmes métadonnées (elles viennent de la fiche), `noindex` en aperçu admin.
  return (await pageNouvelle("connaissances", locale)) ? avecApercu("connaissances", meta) : meta;
}

function formatDate(date: Date | null): string | undefined {
  if (!date) return undefined;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export default async function ConnaissanceDetail({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (locale !== "fr") notFound();
  setRequestLocale(locale);

  const entry = await fetchPublicKbBySlug(slug);
  if (!entry) {
    // GEO-082 — rattrapage par l'historique de slugs AVANT de rendre un 404.
    //
    // L'historique était écrit pour TOUS les types au renommage, mais lu par
    // `/guides` seul : renommer une fiche ailleurs produisait un 404 sec, et
    // le lien externe qui pointait dessus était perdu.
    //
    // Cette route est la route KB GÉNÉRIQUE — elle sert n'importe quel type.
    // Elle ne peut donc pas nommer le type de l'ancienne URL, et n'a pas à le
    // faire : le couple (locale, slug) suffit.
    const hit = await findRedirectFromHistory({ oldSlug: slug, oldLocale: locale as Locale });
    if (hit?.currentPath) permanentRedirect(hit.currentPath);
    // P-technique-4 — essai, ÉTEINT par défaut : fiche retirée → équivalent réel, et
    // seulement si cet équivalent est lui-même public. Sinon 404 assumé.
    const cible = cibleKbFactRetiree(slug);
    if (cible && (await fetchPublicKbBySlug(cible))) {
      permanentRedirect(`/${locale}/connaissances/${cible}`);
    }
    notFound();
  }

  if (await pageNouvelle("connaissances", locale)) {
    const { CorpsConnaissance2027 } = await import("./_v2027/CorpsFiche");
    return <CorpsConnaissance2027 entry={entry} />;
  }

  // KB V4.1 Service Binding — service rattaché (tag service:*) → CTA + Offer.
  const service = await getServiceForEntrySlug(slug);

  // E-E-A-T — attribution à l'auteur réel, Williams Jullin : le byline visible et le nœud
  // Person JSON-LD résolvent l'`@id` author/creator posé par buildArticleJsonLd.
  const personJsonLd = buildPersonWilliamsJsonLd(locale);
  const authorName = FOUNDER.fullName;
  const authorTitle = FOUNDER.jobTitleFr;

  const publishedStr = formatDate(entry.publishedAt);
  const updatedStr = formatDate(entry.updatedAt);
  const typeLabel = TYPE_LABEL[String(entry.type)] ?? "Ressource";
  // Évite la répétition titre = excerpt (fréquent sur les entrées "fact").
  const ex = entry.excerpt?.trim();
  const showExcerpt = Boolean(
    ex && !ex.toLowerCase().startsWith(entry.title.trim().slice(0, 24).toLowerCase()),
  );
  // Titre-phrase (entrées "fait") → H1 plus petit pour ne pas être absurde.
  const titleLong = entry.title.length > 90;

  // Encart chiffre-clé (fact / industry_use_case) — null si aucun chiffre
  // détecté → carte non rendue (anti-doorway : pas de richesse fabriquée).
  const keyFact = extractKeyFact({
    type: entry.type,
    title: entry.title,
    excerpt: entry.excerpt,
  });

  // Sources/références — extraites du body BRUT (sanitizeTiptapHtml strippe les
  // href). Liste vide → section non rendue. Les sources liées alimentent aussi
  // Article.citation[] (Perplexity reprend mot-à-mot les sources citées).
  const sources = extractSources(entry.body);
  const citations = sourcesToCitations(sources);

  // Sommaire — détecte les h2 du body SANITISÉ, injecte ancres + data-speakable.
  // < 3 h2 → bodyHtml inchangé + toc vide (pas de sommaire sur entrée courte).
  // GEO-079/081 — reecriture des liens internes au rendu (cf. le module dedie).
  const { html: bodyHtmlBrut, toc } = buildToc(sanitizeTiptapHtml(entry.body));
  const bodyHtml = prefixerLiensInternes(bodyHtmlBrut, locale);

  // Maillage KB→KB (cluster topique) — relations éditoriales → tags → domaine.
  // Levier d'autorité topique. Masqué si < 2 voisins (composant).
  const relatedKb = await findRelatedKbEntries(slug, { limit: 6 });

  // Image Article = carte OG dynamique (même image que le partage social) →
  // éligibilité rich result Article + Google Discover, à coût LCP nul (l'image
  // n'est pas chargée dans la page, seulement déclarée pour les crawlers).
  const ogImageUrl = urlCarteParDefaut(`/connaissances/${slug}`);

  const articleJsonLd = buildArticleJsonLd({
    title: entry.title,
    description: entry.excerpt ?? entry.title,
    slug: entry.slug,
    locale: "fr",
    publishedAt: entry.publishedAt ?? entry.updatedAt,
    updatedAt: entry.updatedAt,
    section: "Connaissances IA",
    urlSegment: "connaissances",
    imageUrl: ogImageUrl,
    imageAlt: `Carte d'aperçu de la fiche « ${entry.title} », Axion-IA.com`,
    ...(entry.readingTime ? { readingTimeMinutes: entry.readingTime } : {}),
    ...(entry.wordCount ? { wordCount: entry.wordCount } : {}),
    ...(citations.length > 0 ? { citations } : {}),
  });

  return (
    <>
      {/* GEO V2-18 — alternate Markdown brut pour l'ingestion par les LLM. */}
      <link rel="alternate" type="text/markdown" href={`/api/markdown/connaissances/${slug}`} />

      {/* HÉRO éditorial — fond halo-warm + eyebrow terracotta + H1 serif
          (taille adaptative) + réponse directe (AEO) + meta + CTA contextuel.
          Modèle « contenu premium », PAS un hub service (intention informationnelle). */}
      <section className="bg-halo-warm relative overflow-hidden pt-8 pb-14 sm:pt-10 lg:pt-14 lg:pb-20">
        {/* halo terracotta diffus à droite */}
        <div
          aria-hidden="true"
          className="bg-terracotta/15 pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full blur-3xl"
        />
        <Container className="relative">
          <Breadcrumbs
            items={[
              { href: "/connaissances", label: "Connaissances" },
              { href: `/connaissances/${entry.slug}`, label: entry.title },
            ]}
          />
          {/* Eyebrow → pastille centrée sur la page, au-dessus du contenu. */}
          <HeroBadge className="mb-8 sm:mb-10">
            <span
              aria-hidden="true"
              className="bg-terracotta inline-block h-1.5 w-1.5 rounded-full"
            />
            {typeLabel}
          </HeroBadge>
          <div className="mt-8 max-w-3xl">
            <h1
              className={`text-fg font-semibold tracking-tight ${
                titleLong
                  ? "text-[clamp(1.5rem,2.6vw,2.125rem)] leading-[1.25]"
                  : "text-[clamp(2rem,3.6vw,3rem)] leading-[1.12]"
              }`}
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {entry.title}
            </h1>
            {showExcerpt ? (
              <p
                className="text-fg-soft mt-6 text-lg leading-relaxed sm:text-xl"
                data-aeo="answer"
                data-speakable="true"
              >
                {entry.excerpt}
              </p>
            ) : null}
            <p className="text-fg-muted mt-6 text-[13px]">
              <>
                Par{" "}
                <Link
                  href={{ pathname: "/equipe/[slug]", params: { slug: FOUNDER.slug } }}
                  className="text-terracotta-deep font-medium underline-offset-2 hover:underline"
                >
                  {authorName}
                </Link>
                {authorTitle ? <>, {authorTitle}</> : null}
              </>
              <>
                {" "}
                · rédigé avec l&apos;aide de l&apos;IA (
                <Link
                  href="/transparence"
                  className="text-terracotta-deep underline-offset-2 hover:underline"
                >
                  transparence
                </Link>
                )
              </>
              {publishedStr ? <> · publié le {publishedStr}</> : null}
              {updatedStr && updatedStr !== publishedStr ? (
                <> · mis à jour le {updatedStr}</>
              ) : null}
              {entry.readingTime ? <> · {entry.readingTime} min de lecture</> : null}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Cta href="/appel" size="lg">
                Réserver un appel
              </Cta>
              <Cta href="/contact" variant="outline" size="lg">
                Nous écrire
              </Cta>
            </div>
          </div>
        </Container>
      </section>

      {/* Corps de l'article */}
      <Section tone="paper" className="pt-12 pb-16 lg:pt-16 lg:pb-24">
        <Container>
          {/* A11y — <article> sémantique (contenu éditorial). Le landmark main et
              la cible du skip-link sont portés par <main id="main"> du layout :
              NE PAS ajouter role="main"/id ici (doublerait le landmark). */}
          <article className="max-w-3xl">
            {keyFact ? <KeyFactCard fact={keyFact} /> : null}
            <KbToc items={toc} />
            <div
              className="prose prose-axionia max-w-none"
              // P0 audit KB 2026-05-29 : sanitize SSR anti-XSS (whitelist Tiptap).
              // `bodyHtml` = sortie sanitize + ancres h2 injectées par buildToc.
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />
            <KbSources sources={sources} />
            <AiContentDisclaimer locale="fr" className="mt-10" />
          </article>
        </Container>
      </Section>

      {/* Cluster topique KB→KB — maillage interne d'autorité (masqué si < 2). */}
      <KbRelatedEntries items={relatedKb} />

      {/* Articles connexes — évite le dead-end + réduit le bounce sur /connaissances/[slug]. */}
      <SuggestedContent
        variant="articles"
        items={(
          await findRelatedArticles({
            currentSlug: slug,
            currentTitle: entry.title,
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

      {/* KB V4.1 Service Binding — CTA contextuel + Offer JSON-LD (masqué si
          l'entrée n'est rattachée à aucun service via tag service:*). */}
      {service ? <ServiceOfferBlock service={service} /> : null}

      <ContactBand
        eyebrow="Un sujet IA à creuser ?"
        title="Parlons de votre projet IA,"
        titleEm="concrètement"
        description="Un échange pour comprendre votre besoin et vous dire ce qui est réalisable, des gains rapides aux tâches qui se font seules, reliées à vos logiciels. Sans engagement."
        track="-connaissances"
      />

      <JsonLd data={articleJsonLd} />
      {personJsonLd ? <JsonLd data={personJsonLd} /> : null}
    </>
  );
}
