import type { Metadata } from "next";
import { AUTEUR_ARTICLE } from "@/lib/blog/auteur-article";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { routing, STATIC_LOCALES, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { FaqBlock } from "@/components/sections/FaqBlock";
import { CategoryArticlesFilter } from "@/components/blog/CategoryArticlesFilter";
import { CategoryArticleCard } from "@/components/blog/CategoryArticleCard";
import { Cta } from "@/components/marketing/Cta";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { MisAJourLe } from "@/components/marketing/MisAJourLe";
import { getBlogPostsByCategory, getBlogCategoryLabel } from "@/content/transversal";
import {
  getDbArticlesByCategorySlug,
  DB_BLOG_CATEGORY_SLUGS,
  getRenderableBlogCategorySlugs,
} from "@/server/content-gen/blog/category-loader";
import { BLOG_CATEGORY_SLUGS, blogCategoryLabel } from "@/server/content-gen/lib/category-mapper";
import { categoryDescription } from "@/server/content-gen/lib/category-descriptions";
import {
  getCategoryHubContent,
  getCategoryCta,
} from "@/server/content-gen/lib/category-hub-content";
import { buildCategoryJsonLd } from "@/server/content-gen/blog/category-jsonld";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { buildProductMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

// Catégorisation content-gen 2026-06-16 — la page liste désormais aussi les
// articles DB (content-gen) de la catégorie. ISR horaire pour refléter les
// nouvelles publications sans rebuild. dynamicParams=false : seuls les slugs
// FS + les 5 catégories DB content-gen sont valides (autres → 404).
export const dynamicParams = false;
export const revalidate = 3600;

interface CategoryItem {
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly publishedAt: string;
  readonly readingTime: string;
  readonly author: string;
  readonly route: "blog" | "actualites" | "guides";
  readonly featuredImage: string | null;
  readonly featuredImageAlt: string | null;
  readonly photographerName?: string | null;
  readonly photographerUrl?: string | null;
}

export async function generateStaticParams() {
  // Source unique de vérité partagée avec le hub /blog et le fil d'Ariane de
  // /blog/[slug] (getRenderableBlogCategorySlugs) — évite tout mismatch → 404.
  const slugs = Array.from(getRenderableBlogCategorySlugs());
  return slugs.flatMap((slug) => STATIC_LOCALES.map((locale) => ({ locale, slug })));
}

async function resolveLabel(slug: string, locale: Locale): Promise<string | null> {
  // Label sans requête DB (build stub-safe, cf. ADR 0026) : FS legacy, sinon
  // label statique de la catégorie content-gen.
  return getBlogCategoryLabel(slug) ?? blogCategoryLabel(slug, locale);
}

async function loadItems(slug: string, locale: Locale): Promise<CategoryItem[]> {
  const fsPosts: CategoryItem[] = getBlogPostsByCategory(slug).map((p) => ({
    slug: p.slug,
    title: p[locale].title,
    excerpt: p[locale].excerpt,
    publishedAt: p.publishedAt,
    readingTime: p.readingTime,
    author: p.author,
    route: "blog",
    // Articles FS legacy (hardcodés) : pas de hero → pas de photo.
    featuredImage: null,
    featuredImageAlt: null,
  }));
  const dbArticles: CategoryItem[] = (await getDbArticlesByCategorySlug(slug, locale)).map((a) => ({
    ...a,
    author: AUTEUR_ARTICLE.nom,
  }));
  // Content-gen (DB) en premier (contenu le plus récent), puis FS legacy.
  return [...dbArticles, ...fsPosts];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const label = await resolveLabel(slug, locale as Locale);
  if (!label) return {};
  if (await pageNouvelle("blog-rubrique", locale)) {
    const { metaRubrique2027 } = await import("../../_v2027/meta-2027");
    const { articlesDeRubrique } = await import("../../_v2027/CorpsRubrique");
    const auBuildStub = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
    const vide = !auBuildStub && (await articlesDeRubrique(slug)).length === 0;
    return avecApercu("blog-rubrique", await metaRubrique2027(slug, vide));
  }
  const isFr = locale === "fr";
  // Description éditoriale riche (110-140 car., SSOT partagé avec le hub) plutôt
  // qu'une meta thin/générique identique sur 5 pages (audit SEO 2026-06-24).
  // Fallback générique pour les catégories FS legacy hors content-gen.
  const richDescription = categoryDescription(slug, locale as Locale);
  const base = await buildProductMetadata({
    locale,
    path: `/blog/categorie/${slug}`,
    // Pas de « Axion-IA.com » ici : le template `%s · Axion-IA.com` l'appose (sinon doublon).
    title: isFr ? `${label} · Articles` : `${label} · Articles`,
    description:
      richDescription ??
      (isFr
        ? `Articles Axion-IA.com dans la catégorie ${label}.`
        : `Axion-IA.com articles in the ${label} category.`),
    // NOTE-SEO-GEO-HUB §4 : flux RSS déclaré en autodiscovery sur les pages du blog.
    rssFeed: `/${locale}/blog/feed.xml`,
  });
  // Anti-thin (audit e2e 2026-06-17) : noindex une catégorie réellement vide
  // (runtime, hors build stub) pour éviter qu'une page hub sans article soit
  // indexée. follow:true conserve le maillage interne. Au build stub (ADR 0026)
  // la requête renvoie [] → on ne noindex PAS (sinon toutes les catégories le
  // seraient au build) ; l'ISR (revalidate 3600) réévalue avec la vraie DB.
  const isStubBuild = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
  if (!isStubBuild) {
    const posts = await loadItems(slug, locale as Locale);
    if (posts.length === 0) {
      return { ...base, robots: { index: false, follow: true } };
    }
  }
  return base;
}

export default async function BlogCategoryPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const loc = locale as Locale;
  const label = await resolveLabel(slug, loc);
  if (!label) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("blog-rubrique", locale)) {
    const { CorpsRubrique2027 } = await import("../../_v2027/CorpsRubrique");
    return <CorpsRubrique2027 slug={slug} />;
  }
  const isFr = loc === "fr";
  const posts = await loadItems(slug, loc);
  const hub = getCategoryHubContent(slug, loc);
  // CTA adapté à l'activité de cette catégorie (Formations→/formations,
  // Coaching→/un-a-un, Audits→/audit, etc.) — Will 2026-06-24.
  const activityCta = getCategoryCta(slug, loc);

  // Fraîcheur (audit AEO 2026-06-25) — date du dernier article de la catégorie
  // (max publishedAt, déjà chargé). Guard ISO : si aucune date exploitable, les
  // champs date sont omis (pas de crash).
  const latestDate = posts.reduce((max, p) => (p.publishedAt > max ? p.publishedAt : max), "");
  const hasIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(latestDate);

  // Intro citable (NOTE-SEO-GEO-HUB §2) : définition de la catégorie, public,
  // ordre de classement. Le MÊME texte part en `abstract` JSON-LD et sous
  // `#axion-direct-answer` (speakable) — jamais deux formulations divergentes.
  const editorial = categoryDescription(slug, loc);
  const intro = isFr
    ? `${editorial ?? `Les articles de la catégorie ${label} réunissent des méthodes et des cas d'usage IA concrets.`} Cette catégorie s'adresse aux dirigeants d'entreprise, d'association et de collectivité, et ses articles sont classés du plus récent au plus ancien.`
    : `${editorial ?? `Articles in the ${label} category gather concrete AI methods and use cases.`} This category is for small and mid-sized business leaders across France, with articles ordered from newest to oldest.`;

  // Maillage croisé (C, 2026-06-24) — les AUTRES catégories content-gen, pour
  // une navigation latérale entre hubs (renforce le maillage interne).
  const otherCategories = DB_BLOG_CATEGORY_SLUGS.filter((s) => s !== slug).map((s) => ({
    slug: s,
    label: blogCategoryLabel(s, loc) ?? s,
    description: categoryDescription(s, loc) ?? null,
  }));

  const { collection: collectionJsonLd, itemList: itemListJsonLd } = buildCategoryJsonLd({
    locale: loc,
    slug,
    label,
    intro,
    dateModified: hasIsoDate ? latestDate : null,
    posts,
  });

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item « Accueil »
  // est ajouté automatiquement par le composant. Hiérarchie alignée sur l'URL
  // (`/blog/categorie/<slug>`) : le niveau hub « Catégories » est inclus →
  // reflète la structure + ajoute un lien montant vers le hub (maillage).
  const breadcrumbItems = [
    { href: "/blog", label: "Blog" },
    { href: "/blog/categorie", label: isFr ? "Catégories" : "Categories" },
    { href: `/blog/categorie/${slug}`, label },
  ];

  const [featured, ...rest] = posts;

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
              {isFr ? "Catégorie du blog" : "Blog category"}
            </p>
            <h1
              className="text-fg max-w-[28ch] text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.1] font-medium tracking-[-0.015em] text-balance"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {label}
            </h1>
            <p
              id="axion-direct-answer"
              data-answer="true"
              className="text-fg-soft mt-5 max-w-[66ch] text-lg leading-relaxed lg:text-xl lg:leading-[1.6]"
            >
              {intro}
            </p>
            <MisAJourLe locale={loc} date={hasIsoDate ? latestDate : null} contenu={false} />

            {/* Filtre de navigation par prestation — liens réels, zéro JS. */}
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
                {BLOG_CATEGORY_SLUGS.map((categorySlug) => {
                  const categoryLabel = blogCategoryLabel(categorySlug, loc) ?? categorySlug;
                  const current = categorySlug === slug;
                  return (
                    <li key={categorySlug}>
                      <Link
                        href={{
                          pathname: "/blog/categorie/[slug]",
                          params: { slug: categorySlug },
                        }}
                        aria-current={current ? "page" : undefined}
                        className={cn(
                          "inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold no-underline transition",
                          current
                            ? "bg-mocha text-mocha-fg border-mocha"
                            : "border-border-strong bg-paper text-fg hover:border-terracotta hover:text-terracotta-deep",
                        )}
                      >
                        {categoryLabel}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </header>

          {/* Prestation associée — encart discret, filet terracotta (accent). */}
          <aside
            aria-label={isFr ? "La prestation associée" : "Related service"}
            className="border-border bg-paper border-l-terracotta mt-8 flex max-w-[820px] flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl border border-l-[3px] px-5 py-4"
          >
            <p className="text-fg-soft m-0 flex-1 basis-[320px]">
              <strong className="text-fg">
                {isFr
                  ? `Ces articles prolongent la prestation ${label}`
                  : `These articles extend the ${label} service`}
              </strong>
              {isFr
                ? " : des cas d'usage concrets, testés en mission. Vous validez chaque étape."
                : ": concrete use cases, tested in the field. You validate every step."}
            </p>
            <Link
              href={activityCta.href as never}
              className="text-terracotta-deep inline-flex min-h-11 items-center font-semibold no-underline hover:underline hover:underline-offset-4"
            >
              {activityCta.label}
              <span aria-hidden="true"> →</span>
            </Link>
          </aside>

          {featured ? (
            <section className="mt-16 lg:mt-24" aria-labelledby="une-t">
              <h2
                id="une-t"
                className="text-fg mb-7 text-2xl leading-tight font-semibold tracking-[-0.01em] lg:text-4xl lg:leading-[1.17]"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {isFr ? "À la une dans cette catégorie" : "Featured in this category"}
              </h2>
              <div className="max-w-[1000px]">
                <CategoryArticleCard
                  href={`/${featured.route}/${featured.slug}`}
                  title={featured.title}
                  excerpt={featured.excerpt}
                  publishedAt={featured.publishedAt}
                  readingTime={featured.readingTime}
                  author={featured.author}
                  imageUrl={featured.featuredImage}
                  imageAlt={featured.featuredImageAlt}
                  photographerName={featured.photographerName ?? null}
                  photographerUrl={featured.photographerUrl ?? null}
                  locale={loc}
                  priority
                  featured
                />
              </div>
            </section>
          ) : null}

          <section className="mt-16 lg:mt-24" aria-labelledby="tous-t">
            <h2
              id="tous-t"
              className="text-fg mb-7 text-2xl leading-tight font-semibold tracking-[-0.01em] lg:text-4xl lg:leading-[1.17]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {isFr ? `Tous les articles ${label}` : `All ${label} articles`}
            </h2>
            {rest.length > 0 ? (
              <CategoryArticlesFilter
                isFr={isFr}
                locale={loc}
                items={rest.map((p) => ({
                  slug: p.slug,
                  title: p.title,
                  excerpt: p.excerpt,
                  publishedAt: p.publishedAt,
                  readingTime: p.readingTime,
                  author: p.author,
                  route: p.route,
                  featuredImage: p.featuredImage,
                  featuredImageAlt: p.featuredImageAlt,
                  photographerName: p.photographerName ?? null,
                  photographerUrl: p.photographerUrl ?? null,
                }))}
              />
            ) : (
              <p className="text-fg-soft border-border rounded-xl border border-dashed px-4 py-12 text-center text-sm">
                {posts.length === 0
                  ? isFr
                    ? "Aucun article publié dans cette catégorie pour le moment."
                    : "No article published in this category yet."
                  : isFr
                    ? "Cet article est le seul de la catégorie pour le moment."
                    : "This is currently the only article in this category."}
              </p>
            )}
          </section>
        </Container>
      </div>

      {/* Maillage croisé — autres catégories, cartes sobres (maquette v4). */}
      {otherCategories.length > 0 ? (
        <section className="mt-16 lg:mt-24" aria-labelledby="autres-t">
          <Container>
            <h2
              id="autres-t"
              className="text-fg mb-7 text-2xl leading-tight font-semibold tracking-[-0.01em] lg:text-4xl lg:leading-[1.17]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {isFr ? "Les autres catégories" : "Other categories"}
            </h2>
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {otherCategories.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={{
                      pathname: "/blog/categorie/[slug]",
                      params: { slug: category.slug },
                    }}
                    className="group border-border bg-paper shadow-subtle hover:shadow-card focus-visible:outline-terracotta flex h-full flex-col gap-2 rounded-xl border p-5 no-underline transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <h3
                      className="text-fg group-hover:text-terracotta-deep text-xl leading-snug font-semibold transition"
                      style={{ fontFamily: "var(--font-serif)" }}
                    >
                      {category.label}
                    </h3>
                    {category.description ? (
                      <p className="text-fg-soft m-0 line-clamp-2 text-base leading-snug">
                        {category.description}
                      </p>
                    ) : null}
                    <span className="text-terracotta-deep mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold">
                      {isFr ? "Lire les articles" : "Read articles"}
                      <ArrowRight
                        className="h-4 w-4 transition group-hover:translate-x-0.5 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <Cta
                href="/blog/categorie"
                variant="outline"
                size="md"
                className="focus-visible:ring-terracotta"
              >
                {isFr ? "Toutes les catégories" : "All categories"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Cta>
            </div>
          </Container>
        </section>
      ) : null}

      {/* FAQ visible — sans FAQPage tant que les réponses ne sont pas
          définitives (NOTE-SEO-GEO-HUB §3). */}
      {hub.faq.length > 0 ? (
        <FaqBlock
          tone="canvas"
          emitJsonLd={false}
          className="py-16 lg:py-24"
          title={isFr ? "Questions" : "Questions"}
          titleEm={isFr ? "fréquentes" : "& answers"}
          items={hub.faq.map((f, i) => ({
            id: `cat-faq-${i}`,
            question: f.question,
            answer: f.answer,
          }))}
        />
      ) : null}

      {/* Fin de page — bande sable, actions centrées (maquette v4). */}
      <section className="bg-sand py-14 text-center lg:py-20" aria-labelledby="fin-t">
        <Container>
          <h2
            id="fin-t"
            className="text-fg text-2xl leading-tight font-semibold tracking-[-0.01em] lg:text-4xl lg:leading-[1.17]"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr ? `Aller plus loin sur ${label}` : `Go further with ${label}`}
          </h2>
          <p className="text-fg-soft mx-auto mt-4 max-w-[56ch]">
            {isFr
              ? "Au-delà des articles, transformez ces idées en résultats concrets pour votre organisation."
              : "Beyond the articles, turn these ideas into concrete results for your organisation."}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Cta
              href={activityCta.href as never}
              variant="terracotta"
              size="lg"
              className="focus-visible:ring-terracotta"
            >
              {activityCta.label}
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

      {/* NB : le BreadcrumbList JSON-LD est émis par <Breadcrumbs> (avec l'item
          « Accueil », positions correctes). Ne PAS le ré-émettre ici — deux
          BreadcrumbList partageant le même @id = schéma ambigu (audit 2026-06-24). */}
      <JsonLd data={collectionJsonLd} />
      {itemListJsonLd ? <JsonLd data={itemListJsonLd} /> : null}
    </>
  );
}
