// Présentation du hub /blog — maquette v4 validée par Will le 28/11
// (docs/design/gabarits-articles/maquettes-v2/hub-blog.html).
//
// Ce composant est SYNCHRONE et ne reçoit que des données déjà chargées : la
// route (`BlogListingView`) garde la lecture DB/FS, la pagination et les 404 ;
// ici on ne fait que la mise en page. Il est ainsi testable sans base.
//
// Règles tenues :
//   • téléphone d'abord (une colonne), lisible de 320 px à 1280 px ;
//   • fond clair, cartes blanches, terracotta en ACCENT seulement ;
//   • aucun JavaScript navigateur : recherche = formulaire GET, filtres et
//     pagination = vrais liens ;
//   • photos en next/image (largeur + hauteur fixes, CLS = 0) ;
//   • un seul H1 ; H2 par bloc, H3 par prestation, H4 pour les cartes imbriquées ;
//   • un article n'apparaît qu'une fois par page.
import { Link } from "@/i18n/navigation";
import { BlogArticleCard, type BlogCardPost } from "@/components/blog/BlogArticleCard";
import { BlogPagination, blogPagePath } from "@/components/blog/BlogPagination";
import { libelleCategorieBlog } from "@/components/blog/blog-category-labels";
import { JsonLd } from "@/components/marketing/JsonLd";
import { getBlogHomeFaq } from "@/server/content-gen/lib/category-hub-content";
import { buildBreadcrumbJsonLd, buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import type { Locale } from "@/i18n/routing";
import { formaterDateAffichee } from "@/lib/seo/date-affichee";
import { cn } from "@/lib/utils";

export const HUB_H1_FR = "L’IA expliquée aux dirigeants d’entreprise";

/**
 * Paragraphe d'introduction citable (NOTE-SEO-GEO-HUB §2) : repris MOT POUR MOT
 * dans `CollectionPage.abstract` et ciblé par `speakable`.
 */
export const HUB_INTRO_FR =
  "Le blog d’Axion-IA.com publie des guides, des analyses et des définitions pour aider les dirigeants d’entreprise, d’association et de collectivité à comprendre l’IA et à décider quoi en faire dans leur structure. Chaque article indique son auteur, son temps de lecture et sa date de mise à jour.";

const HUB_H1_EN = "AI explained for SME and small-business leaders";
const HUB_INTRO_EN =
  "The Axion-IA.com blog publishes guides, analyses and definitions to help SME and small-business leaders across France understand artificial intelligence and decide what to do with it in their company. Articles are organised around Axion-IA.com’s five services: audit, training, implementation, coaching and websites. Every article shows its author, reading time and update date.";

interface Prestation {
  readonly slug: string;
  readonly labelFr: string;
  readonly labelEn: string;
  readonly descriptionFr: string;
  readonly descriptionEn: string;
  readonly serviceHref: string;
  readonly serviceLabelFr: string;
  readonly serviceLabelEn: string;
}

/** Les cinq prestations, dans l'ordre de la maquette (labels alignés sur la navigation). */
const PRESTATIONS: ReadonlyArray<Prestation> = [
  {
    slug: "blog-audits-ia",
    labelFr: libelleCategorieBlog("blog-audits-ia", "Audit IA"),
    labelEn: "AI audit",
    descriptionFr:
      "Où l’IA peut aider votre entreprise, repérée avec vos équipes avant tout investissement.",
    descriptionEn:
      "Where AI can help your company, identified with your teams before any investment.",
    serviceHref: "/audit",
    serviceLabelFr: "Découvrir la prestation Audit IA",
    serviceLabelEn: "Discover the AI audit service",
  },
  {
    slug: "blog-formations-ia",
    labelFr: libelleCategorieBlog("blog-formations-ia", "Formations IA"),
    labelEn: "AI training",
    descriptionFr:
      "Former vos équipes à l’IA sur leurs propres dossiers : notions, bons réflexes et limites.",
    descriptionEn:
      "Train your teams on AI using their own files: fundamentals, good reflexes and limits.",
    serviceHref: "/formations",
    serviceLabelFr: "Découvrir la prestation Formations IA",
    serviceLabelEn: "Discover the AI training service",
  },
  {
    slug: "blog-implementations-ia",
    labelFr: libelleCategorieBlog("blog-implementations-ia", "Implémentation IA"),
    labelEn: "AI implementation",
    descriptionFr:
      "Mettre l’IA en place pour de vrai : tâches à confier, consignes, vérification, usage durable.",
    descriptionEn:
      "Put AI in place for real: tasks to delegate, instructions, verification, lasting usage.",
    serviceHref: "/implementation",
    serviceLabelFr: "Découvrir la prestation Implémentation IA",
    serviceLabelEn: "Discover the AI implementation service",
  },
  {
    slug: "blog-coaching-1-to-1",
    labelFr: libelleCategorieBlog("blog-coaching-1-to-1", "Coaching IA"),
    labelEn: "AI coaching",
    descriptionFr: "Un dirigeant ou un collaborateur suivi en tête-à-tête pour s’approprier l’IA.",
    descriptionEn: "A leader or team member supported one-to-one to make AI their own.",
    serviceHref: "/un-a-un",
    serviceLabelFr: "Découvrir la prestation Coaching IA",
    serviceLabelEn: "Discover the AI coaching service",
  },
  {
    slug: "blog-sites-web-augmentes",
    labelFr: libelleCategorieBlog("blog-sites-web-augmentes", "Sites web IA"),
    labelEn: "AI websites",
    descriptionFr:
      "Un site web qui s’appuie sur l’IA : contenus, recherche, conversion et maintenance.",
    descriptionEn: "A website powered by AI: content, search, conversion and maintenance.",
    // Offre « sites web avec IA » retirée (22/12/2026) : la rubrique reste, son lien mène à la mise en place.
    serviceHref: "/implementation",
    serviceLabelFr: "Découvrir la mise en place de l’IA",
    serviceLabelEn: "Discover AI implementation",
  },
];

const PRESTATION_SLUGS = new Set(PRESTATIONS.map((p) => p.slug));

/**
 * Ordre d'affichage de la page 1 : une, derniers, puis les groupes par
 * prestation. Exporté pour que le JSON-LD `ItemList` décrive EXACTEMENT ce que
 * le lecteur voit (NOTE §3), sans doublon.
 */
export function partitionnerPageUn(posts: ReadonlyArray<BlogCardPost>): {
  featured: ReadonlyArray<BlogCardPost>;
  latest: ReadonlyArray<BlogCardPost>;
  groups: ReadonlyArray<{ prestation: Prestation; posts: ReadonlyArray<BlogCardPost> }>;
  autres: ReadonlyArray<BlogCardPost>;
} {
  const featured = posts.slice(0, 3);
  const latest = posts.slice(3, 9);
  const reste = posts.slice(9);
  const groups = PRESTATIONS.map((prestation) => ({
    prestation,
    posts: reste.filter((post) => post.categorySlug === prestation.slug),
  })).filter((g) => g.posts.length > 0);
  const autres = reste.filter((post) => {
    const slug = post.categorySlug;
    return !slug || !PRESTATION_SLUGS.has(slug);
  });
  return { featured, latest, groups, autres };
}

interface ItemListInput {
  readonly locale: Locale;
  readonly page: number;
  readonly posts: ReadonlyArray<BlogCardPost>;
  /** Taille de page réelle (défaut 20) : les positions de la page N en dérivent. */
  readonly pageSize?: number;
}

/** `ItemList` aligné sur l'ordre d'affichage réel de la page courante. */
export function buildHubItemListJsonLd({ locale, page, posts, pageSize = 20 }: ItemListInput) {
  const isFr = locale === "fr";
  const offset = (page - 1) * pageSize;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${SITE_URL}/${locale}${blogPagePath(page)}#itemlist`,
    name: isFr ? "Articles du blog Axion-IA.com" : "Axion-IA.com blog articles",
    inLanguage: locale,
    itemListOrder: "https://schema.org/ItemListUnordered",
    numberOfItems: posts.length,
    itemListElement: posts.map((post, index) => ({
      "@type": "ListItem",
      position: offset + index + 1,
      url: `${SITE_URL}/${locale}/blog/${post.slug}`,
      name: post.title,
    })),
  };
}

export interface BlogListingContentProps {
  readonly locale: Locale;
  /** Numéro de page déjà validé par la route. */
  readonly page: number;
  readonly totalPages: number;
  /** Articles de la page courante (≤ pageSize). */
  readonly posts: ReadonlyArray<BlogCardPost>;
  /** Dernière mise à jour connue (date ISO), affichée et déclarée. */
  readonly latestUpdate: string | null;
  /** Taille de page (défaut 20, la valeur de `ARTICLES_PER_PAGE`). */
  readonly pageSize?: number;
}

export function BlogListingContent({
  locale,
  page,
  totalPages,
  posts,
  latestUpdate,
  pageSize = 20,
}: BlogListingContentProps) {
  const isFr = locale === "fr";
  const isFirstPage = page === 1;
  const h1 = isFirstPage
    ? isFr
      ? HUB_H1_FR
      : HUB_H1_EN
    : `${isFr ? HUB_H1_FR : HUB_H1_EN}, page ${page}`;
  const intro = isFirstPage
    ? isFr
      ? HUB_INTRO_FR
      : HUB_INTRO_EN
    : isFr
      ? `Page ${page} du blog Axion-IA.com : les articles plus anciens, du plus récent au plus ancien.`
      : `Page ${page} of the Axion-IA.com blog: older articles, newest first.`;

  // Type explicite : sans lui, la branche « page N » infère des tableaux
  // `never[]` et l'accès aux groupes par prestation devient fragile.
  type Partition = ReturnType<typeof partitionnerPageUn>;
  const { featured, latest, groups, autres }: Partition = isFirstPage
    ? partitionnerPageUn(posts)
    : { featured: [], latest: posts, groups: [], autres: [] };

  // Ordre exact du DOM page 1 → ItemList identique à ce que voit le lecteur.
  const orderedPosts = isFirstPage
    ? [...featured, ...latest, ...groups.flatMap((g) => [...g.posts]), ...autres]
    : [...posts];

  const pagePath = blogPagePath(page);
  const collectionJsonLd = buildCollectionPageJsonLd({
    locale,
    path: pagePath,
    name: h1,
    abstract: intro,
    ...(latestUpdate ? { dateModified: latestUpdate } : {}),
    speakable: { selectors: ["#axion-direct-answer"] },
    mainEntity: { "@id": `${SITE_URL}/${locale}${pagePath}#itemlist` },
    breadcrumb: { "@id": `${SITE_URL}/${locale}${pagePath}#breadcrumb` },
  });
  const itemListJsonLd = buildHubItemListJsonLd({
    locale,
    page,
    posts: orderedPosts,
    pageSize,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd({
    locale,
    items: [
      { name: isFr ? "Accueil" : "Home", href: "/" },
      { name: "Blog", href: "/blog" },
      ...(page > 1 ? [{ name: `Page ${page}`, href: pagePath }] : []),
    ],
  });

  // Un seul `<script type="application/ld+json">` avec un `@graph` (NOTE §3) :
  // le contexte est porté une seule fois par la racine.
  const sansContexte = (node: object): Record<string, unknown> =>
    Object.fromEntries(Object.entries(node).filter(([cle]) => cle !== "@context"));
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      sansContexte(collectionJsonLd),
      sansContexte(itemListJsonLd),
      sansContexte(breadcrumbJsonLd),
    ],
  };

  const faq: ReturnType<typeof getBlogHomeFaq> = isFirstPage ? getBlogHomeFaq(locale) : [];

  return (
    <>
      {/* Haut de page calme : titre, réponse directe, recherche, filtres. */}
      <section className="bg-bg pt-8 pb-2 sm:pt-10 lg:pt-12">
        <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
          <header className="max-w-[820px]">
            <p className="text-terracotta m-0 mb-3 text-[13px] font-semibold tracking-[0.02em]">
              Blog
            </p>
            <h1 className="text-fg m-0 max-w-[28ch] font-serif text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.1] font-medium tracking-[-0.015em] text-balance">
              {h1}
            </h1>
            <p
              id="axion-direct-answer"
              data-speakable
              className="text-fg-soft m-0 mt-5 max-w-[66ch] text-[18px] leading-[1.62] lg:text-[20px] lg:leading-[1.6]"
            >
              {intro}
            </p>
            {isFirstPage && latestUpdate ? (
              <p className="text-fg-muted m-0 mt-3 text-[14px]">
                {isFr ? "Mis à jour le " : "Updated "}
                <time dateTime={latestUpdate}>{formaterDateAffichee(latestUpdate, locale)}</time>
              </p>
            ) : null}

            <form
              className="mt-7 max-w-[640px]"
              role="search"
              action={`/${locale}/${isFr ? "recherche" : "search"}`}
              method="get"
            >
              <label
                htmlFor="blog-recherche-q"
                className="text-fg mb-2 block text-[14px] font-semibold"
              >
                {isFr ? "Rechercher un article" : "Search an article"}
              </label>
              <div className="flex gap-2">
                <input
                  id="blog-recherche-q"
                  name="q"
                  type="search"
                  autoComplete="off"
                  placeholder={isFr ? "Ex. : devis" : "E.g. quote"}
                  className="border-border-field bg-paper text-fg placeholder:text-fg-muted focus-visible:ring-terracotta h-12 min-w-0 flex-1 rounded-xl border px-4 font-sans focus-visible:ring-2 focus-visible:outline-none"
                />
                <button
                  type="submit"
                  className="bg-mocha text-mocha-fg hover:bg-fg inline-flex h-12 shrink-0 items-center justify-center rounded-full px-5 text-[16px] font-semibold transition-colors"
                >
                  {isFr ? "Rechercher" : "Search"}
                </button>
              </div>
            </form>

            <nav
              aria-label={isFr ? "Filtrer par prestation" : "Filter by service"}
              className="mt-5"
            >
              <ul className="flex flex-wrap gap-2">
                <li>
                  <Link
                    href={"/blog" as never}
                    aria-current={page === 1 ? "page" : "true"}
                    className="border-mocha bg-mocha text-mocha-fg inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold"
                  >
                    {isFr ? "Tous les articles" : "All articles"}
                  </Link>
                </li>
                {PRESTATIONS.map((prestation) => (
                  <li key={prestation.slug}>
                    <Link
                      href={
                        `/${isFr ? "blog/categorie" : "blog/category"}/${prestation.slug}` as never
                      }
                      className="border-border-strong bg-paper text-fg hover:border-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold transition-colors"
                    >
                      {isFr ? prestation.labelFr : prestation.labelEn}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </header>
        </div>
      </section>

      {isFirstPage ? (
        <>
          {featured.length > 0 ? (
            <section aria-labelledby="blog-une-titre" className="bg-bg mt-12 lg:mt-16">
              <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
                <h2
                  id="blog-une-titre"
                  className="text-fg m-0 mb-6 font-serif text-[28px] leading-[1.2] font-semibold tracking-[-0.01em] lg:mb-7 lg:text-[36px]"
                >
                  {isFr ? "À la une" : "Featured"}
                </h2>
                <div
                  className={cn(
                    featured.length > 1
                      ? "grid gap-6 lg:grid-cols-[7fr_5fr] lg:items-stretch lg:gap-8"
                      : "max-w-[1000px]",
                  )}
                >
                  <BlogArticleCard
                    post={featured[0]!}
                    locale={locale}
                    variant="featured"
                    priority
                  />
                  {featured.length > 1 ? (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2">
                      {featured.slice(1).map((post) => (
                        <BlogArticleCard
                          key={post.slug}
                          post={post}
                          locale={locale}
                          variant="side"
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          {latest.length > 0 ? (
            <section aria-labelledby="blog-derniers-titre" className="bg-bg mt-14 lg:mt-20">
              <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
                <h2
                  id="blog-derniers-titre"
                  className="text-fg m-0 mb-6 font-serif text-[28px] leading-[1.2] font-semibold tracking-[-0.01em] lg:mb-7 lg:text-[36px]"
                >
                  {isFr ? "Derniers articles" : "Latest articles"}
                </h2>
                <ul
                  // Bloc tournant (les derniers publiés) : exclu de l'empreinte du texte principal (V2-6).
                  data-seo-volatil="true"
                  className="grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8"
                >
                  {latest.map((post, index) => (
                    <li key={post.slug}>
                      <BlogArticleCard
                        post={post}
                        locale={locale}
                        priority={featured.length === 0 && index === 0}
                      />
                    </li>
                  ))}
                </ul>
                {totalPages > 1 ? (
                  <p className="mt-6">
                    <Link
                      href={blogPagePath(2) as never}
                      className="text-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center text-[16px] font-semibold hover:underline hover:underline-offset-4"
                    >
                      {isFr ? "Voir les articles plus anciens" : "See older articles"}
                      <span aria-hidden="true"> →</span>
                    </Link>
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}

          {groups.length > 0 || autres.length > 0 ? (
            <section aria-labelledby="blog-prestations-titre" className="bg-bg mt-14 lg:mt-20">
              <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
                <h2
                  id="blog-prestations-titre"
                  className="text-fg m-0 mb-8 font-serif text-[28px] leading-[1.2] font-semibold tracking-[-0.01em] lg:text-[36px]"
                >
                  {isFr ? "Les articles par prestation" : "Articles by service"}
                </h2>

                {groups.map(({ prestation, posts: groupe }, index) => (
                  <div
                    key={prestation.slug}
                    className={cn(
                      index === 0 ? "mt-0 border-t-0 pt-0" : "border-border mt-10 border-t pt-10",
                    )}
                  >
                    <div className="max-w-[760px]">
                      <h3 className="text-fg m-0 font-serif text-[26px] leading-[1.25] font-semibold">
                        {isFr ? prestation.labelFr : prestation.labelEn}
                      </h3>
                      <p className="text-fg-soft m-0 mt-2 text-[16px]">
                        {isFr ? prestation.descriptionFr : prestation.descriptionEn}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-6">
                        <Link
                          href={
                            `/${isFr ? "blog/categorie" : "blog/category"}/${prestation.slug}` as never
                          }
                          className="text-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center text-[16px] font-semibold hover:underline hover:underline-offset-4"
                        >
                          {isFr
                            ? `Tous les articles ${prestation.labelFr}`
                            : `All ${prestation.labelEn} articles`}
                          <span aria-hidden="true"> →</span>
                        </Link>
                        <Link
                          href={prestation.serviceHref as never}
                          className="text-fg-soft hover:text-terracotta-deep inline-flex min-h-11 items-center text-[16px] font-semibold hover:underline hover:underline-offset-4"
                        >
                          {isFr ? prestation.serviceLabelFr : prestation.serviceLabelEn}
                        </Link>
                      </div>
                    </div>
                    <ul className="mt-5 grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                      {groupe.map((post) => (
                        <li key={post.slug}>
                          <BlogArticleCard
                            post={post}
                            locale={locale}
                            variant="prestation"
                            headingLevel="h4"
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}

                {autres.length > 0 ? (
                  <div className={cn(groups.length > 0 && "border-border mt-10 border-t pt-10")}>
                    <h3 className="text-fg m-0 font-serif text-[26px] leading-[1.25] font-semibold">
                      {isFr ? "Autres articles" : "Other articles"}
                    </h3>
                    <ul className="mt-5 grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                      {autres.map((post) => (
                        <li key={post.slug}>
                          <BlogArticleCard
                            post={post}
                            locale={locale}
                            variant="prestation"
                            headingLevel="h4"
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          <section aria-labelledby="blog-plus-loin-titre" className="bg-bg mt-14 lg:mt-20">
            <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
              <h2
                id="blog-plus-loin-titre"
                className="text-fg m-0 mb-5 font-serif text-[28px] leading-[1.2] font-semibold tracking-[-0.01em] lg:text-[36px]"
              >
                {isFr ? "Pour aller plus loin" : "Go further"}
              </h2>
              <ul className="flex list-none flex-wrap gap-x-8 p-0">
                <li>
                  <Link
                    href={"/guides" as never}
                    className="text-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center text-[16px] font-semibold hover:underline hover:underline-offset-4"
                  >
                    {isFr ? "Les guides complets" : "Full guides"}
                    <span aria-hidden="true"> →</span>
                  </Link>
                </li>
                <li>
                  <Link
                    href={"/glossaire" as never}
                    className="text-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center text-[16px] font-semibold hover:underline hover:underline-offset-4"
                  >
                    {isFr ? "Le glossaire de l’IA" : "The AI glossary"}
                    <span aria-hidden="true"> →</span>
                  </Link>
                </li>
              </ul>
            </div>
          </section>

          {faq.length > 0 ? (
            <section aria-labelledby="blog-faq-titre" className="bg-bg mt-14 lg:mt-20">
              <div className="mx-auto w-full max-w-[820px] px-4 sm:px-6 lg:px-10 xl:px-16">
                <h2
                  id="blog-faq-titre"
                  className="text-fg m-0 mb-5 font-serif text-[28px] leading-[1.2] font-semibold tracking-[-0.01em] lg:text-[36px]"
                >
                  {isFr ? "Questions fréquentes sur le blog" : "Frequently asked questions"}
                </h2>
                {faq.map((item) => (
                  <div key={item.question} className="mt-6">
                    <h3 className="text-fg m-0 font-serif text-[20px] leading-[1.3] font-semibold">
                      {item.question}
                    </h3>
                    <p className="text-fg-soft m-0 mt-1.5 max-w-[70ch] text-[16px]">
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section aria-labelledby="blog-fin-titre" className="bg-sand mt-14 lg:mt-20">
            <div className="mx-auto w-full max-w-[1366px] px-4 py-12 text-center sm:px-6 lg:px-10 lg:py-20 xl:px-16">
              <h2
                id="blog-fin-titre"
                className="text-fg m-0 mx-auto max-w-[22ch] font-serif text-[clamp(2rem,1.4rem+2.4vw,3rem)] leading-[1.08] font-medium tracking-[-0.02em] text-balance"
              >
                {isFr
                  ? "Passer de la lecture à votre entreprise"
                  : "Move from reading to your company"}
              </h2>
              <p className="text-fg-soft m-0 mx-auto mt-4 max-w-[56ch] text-[16px]">
                {isFr
                  ? "Une journée sur place pour repérer ce que l’IA peut faire chez vous, et former vos équipes."
                  : "A one-day session on site to identify what AI can do for you, and train your teams."}
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link
                  href={"/journee-ia" as never}
                  className="bg-terracotta text-paper hover:bg-terracotta-deep inline-flex min-h-12 items-center rounded-full px-5 text-[16px] font-semibold transition-colors"
                >
                  {isFr ? "Découvrir la Journée IA" : "Discover the AI Day"}
                </Link>
                <Link
                  href={"/contact" as never}
                  className="text-fg border-fg hover:bg-paper inline-flex min-h-12 items-center rounded-full border px-5 text-[16px] font-semibold transition-colors"
                >
                  {isFr ? "Nous écrire" : "Email us"}
                </Link>
              </div>
            </div>
          </section>
        </>
      ) : (
        <section aria-labelledby="blog-page-articles-titre" className="bg-bg mt-10 pb-16 lg:mt-14">
          <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
            {/* Un seul bloc de contenu sur une page N : le H2 reste masqué pour
                que les titres de cartes (H3) ne sautent pas un niveau. */}
            <h2 id="blog-page-articles-titre" className="sr-only">
              {isFr ? "Articles" : "Articles"}
            </h2>
            <ul className="grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {latest.map((post) => (
                <li key={post.slug}>
                  <BlogArticleCard post={post} locale={locale} priority={post === latest[0]} />
                </li>
              ))}
            </ul>
            <BlogPagination currentPage={page} totalPages={totalPages} locale={locale} />
          </div>
        </section>
      )}

      {isFirstPage ? (
        <section
          aria-label={isFr ? "Pagination des articles" : "Articles pagination"}
          className="bg-bg pb-16"
        >
          <div className="mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16">
            <BlogPagination currentPage={page} totalPages={totalPages} locale={locale} />
          </div>
        </section>
      ) : null}

      <JsonLd data={graph} />
    </>
  );
}
