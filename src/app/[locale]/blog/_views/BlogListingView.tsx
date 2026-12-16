// Vue partagée du hub /blog — consommée par DEUX routes :
//   - `/blog` (page 1)             → `app/[locale]/blog/page.tsx`
//   - `/blog/page/[num]` (page ≥2) → `app/[locale]/blog/page/[num]/page.tsx`
//
// Audit indexation GSC 2026-07-31 (P1 « BYPASS /fr/blog ») — la pagination
// vivait dans `?page=` : `await searchParams` rendait le hub DYNAMIQUE à chaque
// requête malgré `revalidate = 3600` → Next émettait `Cache-Control: private,
// no-store` → `cf-cache-status: BYPASS` sur le hub blog (mesuré live), origin
// tapé à froid par chaque crawl. En déplaçant la pagination dans le CHEMIN,
// les deux routes redeviennent ISR → cacheables à l'edge comme le reste du site.
// Les anciennes URLs `?page=N` sont 301 vers `/blog/page/N` (next.config).
//
// Fiche HUB-1 (maquette v4 du 2026-11-28) — cette vue ne fait plus que CHARGER
// les données et appliquer les règles de route (404 hors bornes, exception de
// build) ; la présentation vit dans `BlogListingContent`. Les métadonnées, les
// adresses, le JSON-LD et les canonical restent ceux d'avant.

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { buildProductMetadata } from "@/lib/seo";
import { dateAfficheeDeChemin } from "@/lib/seo/date-affichee";
import { loadBlogIndexForView } from "@/server/content-gen/blog/loader";
import { blogPagePath } from "@/components/blog/BlogPagination";
import { BlogListingContent } from "./BlogListingContent";

// V-02 sprint UX 2026-05-22 — pagination v1.
export const ARTICLES_PER_PAGE = 20;

// Réexport conservé : la fabrique de métadonnées et les tests historiques
// attendent `blogPagePath` depuis ce module.
export { blogPagePath };

// Asynchrone depuis le recensement OG 2026-08-17 : `buildProductMetadata`
// consulte les surcharges d'aperçu. Les deux appelants (`/blog` et
// `/blog/page/[num]`) sont déjà des `generateMetadata` async — ils gagnent un
// `await`, rien de plus.
export async function buildBlogListingMetadata(locale: string, page: number): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) return {};
  const titleBase =
    locale === "fr"
      ? "Blog IA pour dirigeants de TPE et PME · Axion-IA.com"
      : "Blog · methodology & AI use cases · Axion-IA.com";
  const title = page > 1 ? `${titleBase} · page ${page}` : titleBase;
  const meta = await buildProductMetadata({
    locale,
    path: blogPagePath(page),
    title,
    description:
      locale === "fr"
        ? "Des guides, analyses et définitions pour comprendre l’IA et décider quoi en faire dans votre entreprise. Écrits pour les dirigeants de TPE et de PME."
        : "Axion-IA.com articles: AI audit methodology, operational quick-wins, custom AI strategy.",
  });
  return {
    ...meta,
    alternates: {
      ...meta.alternates,
      types: { "application/rss+xml": `/${locale}/blog/feed.xml` },
    },
  };
}

/** Date la plus récente connue (mise à jour, sinon publication), jour seul. */
function dateLaPlusRecente(
  posts: ReadonlyArray<{ readonly publishedAt: string; readonly updatedAt: string | null }>,
): string | null {
  let latest = "";
  for (const post of posts) {
    const jour = (post.updatedAt ?? post.publishedAt).slice(0, 10);
    // Une date malformée ne doit ni devenir « la plus récente » ni faire lever
    // `Intl.DateTimeFormat` à l'affichage.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) continue;
    if (Number.isNaN(new Date(`${jour}T00:00:00Z`).getTime())) continue;
    if (jour > latest) latest = jour;
  }
  return latest || null;
}

interface ViewProps {
  locale: string;
  /** Numéro de page ≥ 1, déjà validé structurellement par la route appelante. */
  currentPageRequested: number;
}

export async function BlogListingView({ locale, currentPageRequested }: ViewProps) {
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;

  // P1 (2026-06-21) — index DB-FIRST : la liste fusionne les articles DB
  // (factory content-gen, tier-1+2) ET les articles FS éditoriaux, dédupliqués
  // par slug et triés par date (cf. loadBlogIndexForView). Cap index =
  // scalabilité : on liste les N plus récents (archive profonde via les hubs
  // catégorie + le sitemap, pas via une pagination infinie ici).
  const INDEX_MAX = 300;
  const sortedPosts = (await loadBlogIndexForView(loc)).slice(0, INDEX_MAX);

  // Pagination path-based. Une page hors bornes est un 404 franc (avant : clamp
  // silencieux vers la dernière page — acceptable en `?page=`, mais une URL de
  // CHEMIN hors bornes doit 404 pour ne pas créer d'alias indexables).
  const totalPages = Math.max(1, Math.ceil(sortedPosts.length / ARTICLES_PER_PAGE));
  // 🔴 GEO-061 — l'exception du build stub, sans laquelle on figerait des 404.
  //
  // `generateStaticParams` de `/blog/page/[num]` pré-rend les pages 2 à 5 pour
  // qu'elles entrent dans le manifeste de pré-rendu (sans quoi Next les sert
  // `no-store`, mesuré en production). Or le build tourne avec les URLs stub
  // (ADR 0026) : la base rend 0 article, `totalPages` vaut donc 1, et chacune
  // de ces pages partirait en `notFound()`. On figerait un 404 STATIQUE là où
  // il y avait un 200 dynamique — strictement pire.
  //
  // Au build on laisse donc passer et on rend la coquille vide. Elle est
  // repeuplée par l'ISR, et surtout **immédiatement** par le job de chauffe
  // post-déploiement, qui revalide puis purge ces chemins (les deux listes du
  // job les portent). En production, une page hors bornes reste un 404 franc.
  const auBuildStub = process.env.DATABASE_URL?.includes("stub.invalid") ?? false;
  if (currentPageRequested > totalPages && !auBuildStub) notFound();
  const currentPage = currentPageRequested;
  const offset = (currentPage - 1) * ARTICLES_PER_PAGE;
  const paginatedPosts = sortedPosts.slice(offset, offset + ARTICLES_PER_PAGE);

  // Date affichée = date déclarée en `dateModified` (NOTE §2). Page 1 : la plus
  // récente de l'index ; page N : la plus récente de la page servie. Repli sur
  // la date de la route statique `/blog` quand le build stub ne rend rien.
  const latestUpdate =
    (currentPage === 1 ? dateLaPlusRecente(sortedPosts) : dateLaPlusRecente(paginatedPosts)) ??
    dateAfficheeDeChemin(blogPagePath(currentPage), loc) ??
    null;

  const breadcrumbItems =
    currentPage > 1
      ? [
          { href: "/blog", label: "Blog" },
          { href: blogPagePath(currentPage), label: `Page ${currentPage}` },
        ]
      : [{ href: "/blog", label: "Blog" }];

  return (
    <>
      <Container className="border-border border-b py-3">
        {/* Le BreadcrumbList JSON-LD est émis dans le `@graph` de la page
            (`BlogListingContent`) : une seule source, pas de doublon. */}
        <Breadcrumbs items={breadcrumbItems} emitJsonLd={false} />
      </Container>

      <BlogListingContent
        locale={loc}
        page={currentPage}
        totalPages={totalPages}
        posts={paginatedPosts}
        latestUpdate={latestUpdate}
        pageSize={ARTICLES_PER_PAGE}
      />

      {/* `rel="prev"` / `rel="next"` en complément de la pagination visible
          (NOTE §4 — Google ne s'en sert plus, d'autres moteurs oui). */}
      {currentPage > 1 ? (
        <link rel="prev" href={`/${locale}${blogPagePath(currentPage - 1)}`} />
      ) : null}
      {currentPage < totalPages ? (
        <link rel="next" href={`/${locale}${blogPagePath(currentPage + 1)}`} />
      ) : null}
    </>
  );
}
