import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { FaqBlock } from "@/components/sections/FaqBlock";
import { Cta } from "@/components/marketing/Cta";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { MisAJourLe } from "@/components/marketing/MisAJourLe";
import { BLOG_CATEGORY_SLUGS, blogCategoryLabel } from "@/server/content-gen/lib/category-mapper";
import {
  getBlogCategoryCounts,
  getBlogLatestArticleDate,
} from "@/server/content-gen/blog/category-loader";
import { CATEGORY_DESCRIPTIONS } from "@/server/content-gen/lib/category-descriptions";
import { getBlogHubFaq } from "@/server/content-gen/lib/category-hub-content";
import { buildCategoryHubJsonLd } from "@/server/content-gen/blog/category-jsonld";
import { buildProductMetadata } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

// Hub des catégories de blog (2026-06-24). Liste STABLE des 5 catégories
// content-gen (depuis BLOG_CATEGORY_SLUGS, pas dérivée de la DB) → toujours
// complète même au build stub. ISR horaire pour rafraîchir les comptes.
export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("blog-rubrique", locale)) {
    const { metaCategories2027 } = await import("../_v2027/meta-2027");
    const auBuildStub = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
    const total = auBuildStub
      ? 1
      : Object.values(await getBlogCategoryCounts()).reduce((acc, n) => acc + n, 0);
    return avecApercu("blog-rubrique", await metaCategories2027(total === 0));
  }
  const isFr = locale === "fr";
  const base = await buildProductMetadata({
    locale,
    path: "/blog/categorie",
    title: isFr ? "Catégories du blog · Axion-IA.com" : "Blog categories · Axion-IA.com",
    description: isFr
      ? "Toutes les thématiques du blog Axion-IA.com : formations, coaching, audits, implémentation et sites web augmentés par l'IA. Choisissez une catégorie."
      : "All Axion-IA.com blog topics: training, coaching, audits, implementation and AI-enhanced websites.",
    // NOTE-SEO-GEO-HUB §4 : flux RSS déclaré en autodiscovery sur les pages du blog.
    rssFeed: `/${locale}/blog/feed.xml`,
  });
  // Anti-thin (audit SEO 2026-06-24) — parité avec la page catégorie : si AUCUN
  // article (toutes catégories vides) en runtime réel (hors build stub, où la DB
  // renvoie 0 → l'ISR repeuple sous 1 h), noindex/follow pour ne pas indexer un
  // hub sans contenu. En prod (1000+ articles) ce cas ne se produit pas.
  const isStubBuild = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
  if (!isStubBuild) {
    const counts = await getBlogCategoryCounts();
    const total = Object.values(counts).reduce((acc, n) => acc + n, 0);
    if (total === 0) return { ...base, robots: { index: false, follow: true } };
  }
  return base;
}

export default async function BlogCategoriesHub({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("blog-rubrique", locale)) {
    const { CorpsCategories2027 } = await import("../_v2027/CorpsCategories");
    return <CorpsCategories2027 />;
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  const [counts, latestDate] = await Promise.all([
    getBlogCategoryCounts(),
    getBlogLatestArticleDate(),
  ]);

  const categories = BLOG_CATEGORY_SLUGS.map((slug) => ({
    slug,
    label: blogCategoryLabel(slug, loc) ?? slug,
    description: CATEGORY_DESCRIPTIONS[slug]?.[loc] ?? "",
    count: counts[slug] ?? 0,
  }));
  const totalArticles = categories.reduce((acc, c) => acc + c.count, 0);

  // Intro citable (NOTE-SEO-GEO-HUB §2) : le MÊME texte part en `abstract`
  // JSON-LD et sous `#axion-direct-answer` (speakable).
  const title = isFr ? "Toutes les thématiques" : "All topics";
  const intro = isFr
    ? `Le blog Axion-IA.com réunit ${totalArticles} article${totalArticles > 1 ? "s" : ""} répartis en ${categories.length} catégories : formations, audit, implémentation, coaching et sites web augmentés par l'IA. Chaque catégorie rassemble une méthode et des cas d'usage concrets pour les dirigeants d'entreprise, d'association et de collectivité.`
    : `The Axion-IA.com blog gathers ${totalArticles} article${totalArticles > 1 ? "s" : ""} across ${categories.length} categories: training, audit, implementation, coaching and AI-enhanced websites. Each category bundles a method and concrete use cases for small and mid-sized business leaders across France.`;

  const { collection: collectionJsonLd, itemList: itemListJsonLd } = buildCategoryHubJsonLd({
    locale: loc,
    name: title,
    intro,
    dateModified: latestDate,
    categories,
  });

  const breadcrumbItems = [
    { href: "/blog", label: "Blog" },
    { href: "/blog/categorie", label: isFr ? "Catégories" : "Categories" },
  ];

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      <div className="bg-bg">
        <Container>
          {/* Haut de page — calme, sur fond de page (maquette v4). */}
          <header className="max-w-[820px] pt-8 pb-2 lg:pt-12 lg:pb-4">
            <p className="text-terracotta mb-3 text-[13px] font-semibold tracking-[0.02em]">
              {isFr ? "Catégories du blog" : "Blog categories"}
            </p>
            <h1
              className="text-fg max-w-[28ch] text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.1] font-medium tracking-[-0.015em] text-balance"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {title}
            </h1>
            <p
              id="axion-direct-answer"
              data-answer="true"
              className="text-fg-soft mt-5 max-w-[66ch] text-lg leading-relaxed lg:text-xl lg:leading-[1.6]"
            >
              {intro}
            </p>
            <MisAJourLe locale={loc} date={latestDate} contenu={false} />

            <nav
              aria-label={isFr ? "Filtrer par prestation" : "Filter by service"}
              className="mt-4"
            >
              <ul className="flex flex-wrap gap-2">
                <li>
                  <Link
                    href="/blog"
                    className="border-border-strong bg-paper text-fg hover:border-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold no-underline transition"
                  >
                    {isFr ? "Tous les articles" : "All articles"}
                  </Link>
                </li>
              </ul>
            </nav>
          </header>

          <section className="mt-16 lg:mt-24" aria-labelledby="categories-t">
            <h2
              id="categories-t"
              className="text-fg mb-7 text-2xl leading-tight font-semibold tracking-[-0.01em] lg:text-4xl lg:leading-[1.17]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {isFr ? "Les 5 catégories" : "The 5 categories"}
            </h2>
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={{
                      pathname: "/blog/categorie/[slug]",
                      params: { slug: category.slug },
                    }}
                    className="group border-border bg-paper shadow-subtle hover:shadow-card focus-visible:outline-terracotta flex h-full flex-col gap-3 rounded-xl border p-6 no-underline transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <h3
                        className="text-fg group-hover:text-terracotta-deep text-xl leading-snug font-semibold transition"
                        style={{ fontFamily: "var(--font-serif)" }}
                      >
                        {category.label}
                      </h3>
                      <span className="border-border text-fg-muted shrink-0 rounded-full border px-2.5 py-1 text-xs tabular-nums">
                        {category.count}{" "}
                        {isFr ? `article${category.count > 1 ? "s" : ""}` : "articles"}
                      </span>
                    </span>
                    {category.description ? (
                      <p className="text-fg-soft m-0 line-clamp-2 text-base leading-relaxed">
                        {category.description}
                      </p>
                    ) : null}
                    <span className="text-terracotta-deep mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold">
                      {isFr ? "Voir les articles" : "See articles"}
                      <ArrowRight
                        className="h-4 w-4 transition group-hover:translate-x-0.5 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </Container>
      </div>

      {/* FAQ visible + FAQPage JSON-LD (AEO / featured snippets / AI Overviews). */}
      <FaqBlock
        tone="canvas"
        // NOTE-SEO-GEO-HUB §3 : pas de FAQPage tant que les réponses ne sont
        // pas définitives. La FAQ reste visible, sans balisage FAQPage.
        emitJsonLd={false}
        className="py-16 lg:py-24"
        title={isFr ? "Questions" : "Questions"}
        titleEm={isFr ? "fréquentes" : "& answers"}
        items={getBlogHubFaq(loc).map((f, i) => ({
          id: `hub-faq-${i}`,
          question: f.question,
          answer: f.answer,
        }))}
      />

      {/* Fin de page — bande sable, actions centrées (maquette v4). */}
      <section className="bg-sand py-14 text-center lg:py-20" aria-labelledby="fin-t">
        <Container>
          <h2
            id="fin-t"
            className="text-fg text-2xl leading-tight font-semibold tracking-[-0.01em] lg:text-4xl lg:leading-[1.17]"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr
              ? "Prêt à activer l'IA dans votre organisation"
              : "Ready to bring AI to your organisation"}
          </h2>
          <p className="text-fg-soft mx-auto mt-4 max-w-[56ch]">
            {isFr
              ? "Formation, coaching, audit, implémentation ou site augmenté : on vous oriente vers la bonne approche pour votre situation."
              : "Training, coaching, audit, implementation or augmented site: we point you to the right approach for your situation."}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Cta
              href="/appel"
              variant="terracotta"
              size="lg"
              className="focus-visible:ring-terracotta"
            >
              {isFr ? "Réserver un appel" : "Book a call"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Cta>
            <Cta
              href="/contact"
              variant="outline"
              size="lg"
              className="focus-visible:ring-terracotta"
            >
              {isFr ? "Nous écrire" : "Write to us"}
            </Cta>
          </div>
        </Container>
      </section>

      <JsonLd data={collectionJsonLd} />
      <JsonLd data={itemListJsonLd} />
    </>
  );
}
