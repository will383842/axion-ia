import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, STATIC_LOCALES, type Locale } from "@/i18n/routing";
import { auteurJsonLd } from "@/lib/seo/plume-ia";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { ArticleCard } from "@/components/marketing/ArticleCard";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { getAllBlogTagSlugs, getBlogPostsByTag } from "@/content/transversal";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { buildProductMetadata, buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

// Audit indexation 2026-05-18 P0-7 — anti-soft 404 (slugs FS-only).
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllBlogTagSlugs().flatMap((slug) => STATIC_LOCALES.map((locale) => ({ locale, slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("blog-facette", locale)) {
    const { metaFacette } = await import("../../_v2027/facettes");
    return avecApercu(
      "blog-facette",
      await metaFacette({
        type: "tag",
        chemin: `/blog/tag/${slug}`,
        nom: `#${slug}`,
        posts: getBlogPostsByTag(slug),
        alternates: { fr: `/blog/tag/${slug}` },
      }),
    );
  }
  const isFr = locale === "fr";
  return buildProductMetadata({
    locale,
    path: `/blog/tag/${slug}`,
    title: isFr ? `Tag #${slug} · Axion-IA.com` : `Tag #${slug} · Axion-IA.com`,
    description: isFr
      ? `Articles Axion-IA.com tagués #${slug}.`
      : `Axion-IA.com articles tagged #${slug}.`,
  });
}

export default async function BlogTagPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const posts = getBlogPostsByTag(slug);
  if (posts.length === 0) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("blog-facette", locale)) {
    const { CorpsFacette2027 } = await import("../../_v2027/CorpsFacette");
    const { carteDepuisPost } = await import("../../_v2027/facettes");
    const { illustrerCartes } = await import("../../_v2027/images-des-cartes");
    return (
      <CorpsFacette2027
        type="tag"
        nom={`#${slug}`}
        chemin={`/blog/tag/${slug}`}
        articles={await illustrerCartes(posts.map(carteDepuisPost))}
      />
    );
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  const collectionJsonLd = buildCollectionPageJsonLd({
    locale: loc,
    path: `/blog/tag/${slug}`,
    name: `#${slug} — ${isFr ? "Articles Axion-IA.com" : "Axion-IA.com articles"}`,
    isPartOf: { "@type": "WebSite", name: "Axion-IA.com", url: SITE_URL },
    hasPart: posts.map((p) => ({
      "@type": "Article",
      headline: p[loc].title,
      url: `${SITE_URL}/${locale}/blog/${p.slug}`,
      datePublished: p.publishedAt,
      author: auteurJsonLd(p.author, SITE_URL),
    })),
  });

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [
    { href: "/blog", label: "Blog" },
    { href: `/blog/tag/${slug}`, label: `#${slug}` },
  ];

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <Section
        titleAs="h1"
        eyebrow="Tag"
        title={isFr ? "Articles taggés" : "Tagged"}
        titleEm={`#${slug}`}
        description={
          isFr
            ? `${posts.length} article${posts.length > 1 ? "s" : ""} tagué${posts.length > 1 ? "s" : ""}.`
            : `${posts.length} tagged article${posts.length > 1 ? "s" : ""}.`
        }
      />
      <Section>
        <Container>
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
        </Container>
      </Section>
      <JsonLd data={collectionJsonLd} />
    </>
  );
}
