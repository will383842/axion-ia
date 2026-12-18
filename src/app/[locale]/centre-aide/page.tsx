import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { HeroBadge } from "@/components/marketing/HeroBadge";
import { Cta } from "@/components/marketing/Cta";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Illustration } from "@/components/visual/Illustration";
import { EditorialPhotoCredit } from "@/components/media/EditorialPhotoCredit";
import { HelpHeroSchema } from "@/components/sections/HelpHeroSchema";
import { slugify } from "@/content/transversal";
import { listHelpArticles } from "@/lib/help-articles/reader";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { buildProductMetadata, buildWebPageJsonLd, SITE_URL } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : version nouvelle seulement si la clé vaut « nouvelle », ou en aperçu admin (noindex).
  if (await pageNouvelle("aide", locale)) {
    const { metaHubAide } = await import("./_v2027/meta-2027");
    return avecApercu("aide", await metaHubAide());
  }
  return buildProductMetadata({
    locale,
    path: "/centre-aide",
    title:
      locale === "fr"
        ? "Centre d’aide : audit, formation, projet · Axion-IA.com"
        : "Help center · Axion-IA.com",
    description:
      locale === "fr"
        ? "Réponses pratiques : préparer une intervention, comprendre un audit IA. Facturation et TVA, sécurité des données, livraison : une page par question."
        : "Axion-IA.com help center: practical guides, tutorials, user support.",
    alternates: { fr: "/centre-aide", en: "/help" },
  });
}

export default async function HelpCenter({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement). L'ancien code suit, inchangé.
  if (await pageNouvelle("aide", locale)) {
    const { CorpsHubAide2027 } = await import("./_v2027/CorpsAide");
    const { articlesAide } = await import("./_v2027/donnees");
    return <CorpsHubAide2027 articles={await articlesAide()} />;
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [{ href: "/centre-aide", label: isFr ? "Centre d'aide" : "Help center" }];

  // P0-5 2026-05-18 — reader unifié (flag `HELP_BACKEND_UNIFIED`) qui lit DB
  // Prisma `HelpArticle` si activé, fallback `HELP_ARTICLES` hardcode sinon.
  // Comportement prod actuel inchangé tant que Will n'active pas la flag.
  const helpArticles = await listHelpArticles();

  // Group articles by category — each category becomes a clickable card
  // pointing to /centre-aide/categorie/{slug} (which already exists).
  const categoriesMap = new Map<
    string,
    { label: string; slug: string; articles: typeof helpArticles }
  >();
  for (const article of helpArticles) {
    const catSlug = slugify(article.category);
    const existing = categoriesMap.get(catSlug);
    if (existing) {
      categoriesMap.set(catSlug, {
        ...existing,
        articles: [...existing.articles, article],
      });
    } else {
      categoriesMap.set(catSlug, {
        label: article.category,
        slug: catSlug,
        articles: [article],
      });
    }
  }
  const categories = [...categoriesMap.values()];
  const categoryBase = isFr ? "/centre-aide/categorie" : "/help/category";
  const articleBase = isFr ? "/centre-aide" : "/help";

  // ItemList JSON-LD — exposes every article URL to crawlers from the index
  // (was orphan before; only the sitemap pointed at them).
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: isFr ? "Articles d'aide Axion-IA.com" : "Axion-IA.com help articles",
    itemListElement: helpArticles.map((article, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${SITE_URL}/${locale}${articleBase}/${article.slug}`,
      name: article[loc].title,
    })),
  } as const;

  const helpWebPageJsonLd = buildWebPageJsonLd({
    locale: loc,
    path: "/centre-aide",
    name: isFr ? "Centre d'aide · Axion-IA.com" : "Help center · Axion-IA.com",
    speakable: { selectors: ["[data-aeo='help-intro']"] },
  });

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      {/* HERO 2-col — texte à gauche, HelpHeroSchema (constellation 6 thématiques) à droite */}
      <section className="bg-halo-warm text-fg relative pt-12 pb-20 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28">
        <Container className="relative">
          {/* Eyebrow → pastille centrée sur la page, au-dessus de la grille. */}
          <HeroBadge className="mb-8 sm:mb-10">
            <span
              aria-hidden="true"
              className="bg-terracotta inline-block h-1.5 w-1.5 rounded-full"
            />
            {isFr ? "Centre d'aide" : "Help center"}
          </HeroBadge>
          <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14 xl:gap-16">
            <div className="max-w-xl">
              <h1 className="display-editorial text-fg">
                {isFr ? "Centre d’aide : trouver une réponse " : "Find a quick "}
                <span
                  className="text-terracotta mx-2 italic"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {isFr ? "rapide" : "answer"}
                </span>
              </h1>
              <p
                data-aeo="help-intro"
                className="text-fg-soft mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl"
              >
                {isFr
                  ? "Le centre d’aide d’Axion-IA.com répond aux questions pratiques sur un projet IA : préparer une intervention, comprendre un audit, la mise en place, la facturation et la TVA, la sécurité des données et la livraison. Chaque question a sa propre page, rangée dans une famille de thèmes."
                  : "Articles grouped by topic. Each question opens on its own indexable page. 6 main families cover the essentials."}
              </p>
            </div>
            <HelpHeroSchema
              isFr={isFr}
              className="hero-schema"
              ariaLabel={
                isFr
                  ? "Schéma : centre d'aide Axion-IA.com organisé en 6 thématiques principales (démarrer, souveraineté, coûts & ROI, cas d'usage, formation, intégration)."
                  : "Diagram: Axion-IA.com help center organised into 6 main topics (get started, sovereignty, costs & ROI, use cases, training, integration)."
              }
            />
          </div>
        </Container>
      </section>

      {/* MID-SECTION — placeholder illustration bibliothèque conseils */}
      <Section>
        <Container>
          <div className="mx-auto max-w-3xl">
            <Illustration
              slot="AIDE-01-hero"
              aspectRatio="16:9"
              filenameTarget="public/illustrations/centre-aide-hero.avif"
              src="/illustrations/centre-aide-hero.avif"
              caption={
                isFr
                  ? "Bibliothèque éditoriale — réponses rangées comme dans un manuel"
                  : "Editorial library — answers organised like in a manual"
              }
              alt={
                isFr
                  ? "Pièce aux étagères de bois garnies de livres et d'objets, avec une lampe allumée et un canapé en cuir rouge"
                  : "Library shelves filled with books, lit by daylight."
              }
            />
            <EditorialPhotoCredit slot="centre-aide-hero" />
          </div>
        </Container>
      </Section>

      <Section eyebrow={isFr ? "Thématiques" : "Topics"}>
        <Container>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <li key={category.slug}>
                <a
                  href={`/${locale}${categoryBase}/${category.slug}`}
                  className="group block h-full"
                >
                  <Card className="cta-lift h-full">
                    <CardHeader>
                      <CardTitle className="flex items-start justify-between gap-3">
                        <span>{category.label}</span>
                        <ArrowUpRight
                          className="text-fg-muted group-hover:text-primary mt-1 h-4 w-4 shrink-0 transition"
                          aria-hidden="true"
                        />
                      </CardTitle>
                      <CardDescription>
                        {isFr
                          ? `${category.articles.length} article${category.articles.length > 1 ? "s" : ""}`
                          : `${category.articles.length} article${category.articles.length > 1 ? "s" : ""}`}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="text-fg-soft space-y-1.5 text-sm">
                        {category.articles.slice(0, 3).map((a) => (
                          <li key={a.slug} className="line-clamp-1">
                            · {a[loc].title}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </Section>

      <Section eyebrow={isFr ? "Tous les articles" : "All articles"} tone="paper">
        <Container>
          <ul className="border-border divide-border divide-y border-y">
            {helpArticles.map((article) => (
              <li key={article.slug}>
                <a
                  href={`/${locale}${articleBase}/${article.slug}`}
                  className="group flex items-center justify-between gap-4 py-5"
                >
                  <div className="min-w-0">
                    <p className="text-fg-muted mb-1 text-xs font-medium tracking-[0.12em] uppercase">
                      {article.category}
                    </p>
                    <p className="text-fg group-hover:text-primary text-base font-medium transition">
                      {article[loc].title}
                    </p>
                    <p className="text-fg-soft mt-1 line-clamp-1 text-sm">{article[loc].excerpt}</p>
                  </div>
                  <ArrowUpRight
                    className="text-fg-muted group-hover:text-primary h-4 w-4 shrink-0 transition"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </Section>

      <CtaBlock
        title={isFr ? "Question non couverte ?" : "Question not covered?"}
        description={isFr ? "Contactez-nous." : "Contact us."}
        cta={
          <Cta href="/contact" size="lg">
            Contact →
          </Cta>
        }
      />

      <JsonLd data={itemListJsonLd} />
      <JsonLd data={helpWebPageJsonLd} />
    </>
  );
}
