import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ArrowRight, FileText } from "lucide-react";
import { routing, STATIC_LOCALES, type Locale } from "@/i18n/routing";
import { auteurJsonLd } from "@/lib/seo/plume-ia";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { ArticleCard } from "@/components/marketing/ArticleCard";
import { Cta } from "@/components/marketing/Cta";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import {
  getAllBlogSectorSlugs,
  getBlogPostsBySector,
  getSectorLabel,
  resolveTier,
  type BlogSector,
} from "@/content/blog";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { buildProductMetadata, buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

// Sprint 14.10 (2026-05-08) — page taxonomie secteur (16 secteurs).
// Anti-doorway HCU 2024 : tier-2/3 articles affichés en lien interne mais
// CollectionPage JSON-LD ne contient que tier-1 (signal qualité Google).

// Audit indexation 2026-05-18 P0-7 — anti-soft 404 (slugs FS-only).
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllBlogSectorSlugs().flatMap((slug) =>
    STATIC_LOCALES.map((locale) => ({ locale, slug })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const isFr = locale === "fr";
  const sectorSlugs = getAllBlogSectorSlugs();
  if (!sectorSlugs.includes(slug as BlogSector)) return {};
  const label = getSectorLabel(slug as BlogSector, isFr ? "fr" : "en");
  if (await pageNouvelle("blog-facette", locale)) {
    const { metaFacette } = await import("../../_v2027/facettes");
    return avecApercu(
      "blog-facette",
      await metaFacette({
        type: "secteur",
        chemin: `/blog/secteur/${slug}`,
        nom: label,
        posts: getBlogPostsBySector(slug as BlogSector),
        alternates: { fr: `/blog/secteur/${slug}`, en: `/blog/sector/${slug}` },
      }),
    );
  }
  return buildProductMetadata({
    locale,
    path: `/blog/secteur/${slug}`,
    title: isFr
      ? `${label} · Articles IA Axion-IA.com par secteur`
      : `${label} · Axion-IA.com AI articles by sector`,
    description: isFr
      ? `Articles Axion-IA.com dédiés au secteur ${label.toLowerCase()} : audit IA, interventions, implémentation, cas d'usage métier.`
      : `Axion-IA.com articles dedicated to the ${label.toLowerCase()} sector: AI audit, sessions, implementation, sector-specific use cases.`,
    alternates: { fr: `/blog/secteur/${slug}`, en: `/blog/sector/${slug}` },
  });
}

export default async function BlogSectorPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const sectorSlugs = getAllBlogSectorSlugs();
  if (!sectorSlugs.includes(slug as BlogSector)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";
  const label = getSectorLabel(slug as BlogSector, isFr ? "fr" : "en");
  const posts = getBlogPostsBySector(slug as BlogSector);
  if (await pageNouvelle("blog-facette", locale)) {
    const { CorpsFacette2027 } = await import("../../_v2027/CorpsFacette");
    const { carteDepuisPost } = await import("../../_v2027/facettes");
    const { illustrerCartes } = await import("../../_v2027/images-des-cartes");
    return (
      <CorpsFacette2027
        type="secteur"
        nom={label}
        chemin={`/blog/secteur/${slug}`}
        articles={await illustrerCartes(posts.map(carteDepuisPost))}
        changer={getAllBlogSectorSlugs().map((s) => ({
          href: `/fr/blog/secteur/${s}`,
          libelle: getSectorLabel(s, "fr"),
          courant: s === slug,
        }))}
      />
    );
  }
  const tier1Posts = posts.filter((p) => resolveTier(p) === "tier-1-indexable");

  const collectionJsonLd = buildCollectionPageJsonLd({
    locale: loc,
    path: `/blog/${isFr ? "secteur" : "sector"}/${slug}`,
    name: `${label} — ${isFr ? "Articles Axion-IA.com" : "Axion-IA.com articles"}`,
    isPartOf: { "@type": "WebSite", name: "Axion-IA.com", url: SITE_URL },
    hasPart: tier1Posts.map((p) => ({
      "@type": "Article",
      headline: p[loc].title,
      url: `${SITE_URL}/${locale}/blog/${p.slug}`,
      datePublished: p.publishedAt,
      ...(p.updatedAt ? { dateModified: p.updatedAt } : {}),
      author: auteurJsonLd(p.author, SITE_URL),
    })),
  });

  const breadcrumbItems = [
    { href: "/blog", label: "Blog" },
    { href: `/blog/secteur/${slug}`, label },
  ];

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <Section
        titleAs="h1"
        eyebrow={isFr ? "Secteur" : "Sector"}
        title={isFr ? "Articles IA pour le secteur" : "AI articles for the"}
        titleEm={label}
        titleTail={isFr ? "" : " sector"}
        description={
          isFr
            ? `${posts.length} article${posts.length > 1 ? "s" : ""} dédié${posts.length > 1 ? "s" : ""} aux entreprises du secteur ${label.toLowerCase()}. Audit IA, interventions, implémentation et cas d'usage métiers documentés par Axion-IA.com.`
            : `${posts.length} article${posts.length > 1 ? "s" : ""} dedicated to ${label.toLowerCase()} sector businesses. AI audit, sessions, implementation and sector-specific use cases documented by Axion-IA.com.`
        }
      >
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Cta href="/blog" size="lg">
            {isFr ? "Voir tous les articles" : "See all articles"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Cta>
          <Cta href="/audit" variant="outline" size="lg">
            {isFr ? "Demander un audit sur place" : "Request an on-site audit"}
          </Cta>
        </div>
      </Section>
      <Section>
        <Container>
          {posts.length > 0 ? (
            <ul className="xs:grid-cols-2 grid grid-cols-1 gap-6 md:grid-cols-3">
              {posts.map((p) => (
                <li key={p.slug}>
                  <ArticleCard
                    href={`/blog/${p.slug}`}
                    title={p[loc].title}
                    excerpt={p[loc].excerpt}
                    publishedAt={p.publishedAt}
                    readingTime={p.readingTime}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-soft text-center text-base leading-relaxed">
              <FileText aria-hidden="true" className="text-fg-muted mx-auto mb-3 h-8 w-8" />
              {isFr
                ? "Pas encore d'article dédié à ce secteur. Le contenu arrive."
                : "No article yet for this sector. Content coming soon."}
            </p>
          )}
        </Container>
      </Section>
      <JsonLd data={collectionJsonLd} />
    </>
  );
}
