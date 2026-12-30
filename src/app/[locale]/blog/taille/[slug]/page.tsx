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
  getAllBlogCompanySizeSlugs,
  getBlogPostsByCompanySize,
  getCompanySizeLabel,
  resolveTier,
  type BlogCompanySize,
} from "@/content/blog";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { buildProductMetadata, buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

// Sprint 14.10 (2026-05-08) — page taxonomie taille entreprise (5 tailles).

// Audit indexation 2026-05-18 P0-7 — anti-soft 404 (slugs FS-only).
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllBlogCompanySizeSlugs().flatMap((slug) =>
    STATIC_LOCALES.map((locale) => ({ locale, slug })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const isFr = locale === "fr";
  const sizeSlugs = getAllBlogCompanySizeSlugs();
  if (!sizeSlugs.includes(slug as BlogCompanySize)) return {};
  const label = getCompanySizeLabel(slug as BlogCompanySize, isFr ? "fr" : "en");
  if (await pageNouvelle("blog-facette", locale)) {
    const { metaFacette } = await import("../../_v2027/facettes");
    return avecApercu(
      "blog-facette",
      await metaFacette({
        type: "taille",
        chemin: `/blog/taille/${slug}`,
        nom: label,
        posts: getBlogPostsByCompanySize(slug as BlogCompanySize),
        alternates: { fr: `/blog/taille/${slug}`, en: `/blog/size/${slug}` },
      }),
    );
  }
  return buildProductMetadata({
    locale,
    path: `/blog/taille/${slug}`,
    title: isFr ? `${label} · Articles IA Axion-IA.com` : `${label} · Axion-IA.com AI articles`,
    description: isFr
      ? `Articles Axion-IA.com dédiés aux ${label} : cas d'usage IA, audit, interventions, implémentation adaptés à votre taille d'entreprise.`
      : `Axion-IA.com articles for ${label} businesses: AI use cases, audit, sessions, implementation tailored to your company size.`,
    alternates: { fr: `/blog/taille/${slug}`, en: `/blog/size/${slug}` },
  });
}

export default async function BlogCompanySizePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const sizeSlugs = getAllBlogCompanySizeSlugs();
  if (!sizeSlugs.includes(slug as BlogCompanySize)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";
  const label = getCompanySizeLabel(slug as BlogCompanySize, isFr ? "fr" : "en");
  const posts = getBlogPostsByCompanySize(slug as BlogCompanySize);
  if (await pageNouvelle("blog-facette", locale)) {
    const { CorpsFacette2027 } = await import("../../_v2027/CorpsFacette");
    const { carteDepuisPost } = await import("../../_v2027/facettes");
    const { illustrerCartes } = await import("../../_v2027/images-des-cartes");
    return (
      <CorpsFacette2027
        type="taille"
        nom={label}
        chemin={`/blog/taille/${slug}`}
        articles={await illustrerCartes(posts.map(carteDepuisPost))}
        changer={getAllBlogCompanySizeSlugs().map((s) => ({
          href: `/fr/blog/taille/${s}`,
          libelle: getCompanySizeLabel(s, "fr"),
          courant: s === slug,
        }))}
      />
    );
  }
  const tier1Posts = posts.filter((p) => resolveTier(p) === "tier-1-indexable");

  const collectionJsonLd = buildCollectionPageJsonLd({
    locale: loc,
    path: `/blog/${isFr ? "taille" : "size"}/${slug}`,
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
    { href: `/blog/taille/${slug}`, label },
  ];

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <Section
        titleAs="h1"
        eyebrow={isFr ? "Taille entreprise" : "Company size"}
        title={isFr ? "Articles IA pour" : "AI articles for"}
        titleEm={label}
        description={
          isFr
            ? `${posts.length} article${posts.length > 1 ? "s" : ""} adapté${posts.length > 1 ? "s" : ""} aux ${label} (TPE, PME, grandes PME ou organisations multi-sites selon le filtre). Cas d'usage IA, audit, interventions et implémentation calibrés selon vos contraintes.`
            : `${posts.length} article${posts.length > 1 ? "s" : ""} tailored for ${label} businesses. AI use cases, audit, sessions and implementation calibrated to your constraints.`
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
                ? "Pas encore d'article calibré pour cette taille d'entreprise."
                : "No article yet for this company size."}
            </p>
          )}
        </Container>
      </Section>
      <JsonLd data={collectionJsonLd} />
    </>
  );
}
