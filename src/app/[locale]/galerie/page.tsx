/**
 * Public page — `/[locale]/galerie/page.tsx` (INDEX galerie + filtres URL)
 *
 * Affiche grid d'images avec filtres URL params (module, subModule, targetCity, etc.).
 * Server Component avec ISR `revalidate=3600`.
 * Cible : LCP ≤ 1800ms p75, INP ≤ 80ms, CLS ≤ 0.05.
 *
 * À placer dans `axionia/src/app/[locale]/galerie/page.tsx`.
 */

import type { Metadata } from "next";
import type { Prisma } from "../../../../prisma/generated/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { visuelsSansPrix } from "@/lib/galerie/retirer-prix-affiches";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { exclureGrenobleDuHub } from "@/lib/galerie/sans-grenoble";
import { buildGalleryHubGraph } from "@/server/image-bank/services/image-jsonld-graph.service";
import { buildImageFaqJsonLd } from "@/server/image-bank/services/image-faq.service";
import { isValidModule, type Module } from "@/server/image-bank/taxonomy";
import {
  type Filters,
  activeFreeFilters,
  buildHubDescription,
  buildHubH1,
  buildHubTitle,
  buildQueryString,
  contenuEditorial,
  hasUnknownFilter,
  isBareHub,
  libellePublic,
  parsePageNumber,
} from "./filtres";
import { type CleOffre, LIEN_VILLES, OFFRES_HUB, TITRES_SECTIONS } from "./hub-contenu";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";

const PAGE_SIZE = 24;

// ──────────────────────────────────────────────────────────
// Metadata dynamique selon filtres
// ──────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en" }>;
  searchParams: Promise<Filters>;
}): Promise<Metadata> {
  const { locale } = await params;
  const filters = await searchParams;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";

  const pageNum = parsePageNumber(filters.page) ?? 1;
  // G9-4 — vue filtrée sans aucune image publiée : 200 mais noindex,follow.
  let vueSansImage = false;
  if (!hasUnknownFilter(filters) && !isBareHub(filters, 1)) {
    const nb = await prisma.imageAsset.count({
      where: buildWhere(filters, locale),
    });
    vueSansImage = nb === 0;
  }
  const title = buildHubTitle(filters, pageNum, locale);
  const description = buildHubDescription(filters, pageNum, locale);

  // G1 — chaque page paginée FR est sa PROPRE canonique. La page 1 reste le
  // hub nu (`/fr/galerie`), les suivantes déclarent `?page=N`. Sans cela, les
  // pages 2 à 12 se déclaraient toutes copies de la page 1.
  // L'EN est laissé tel quel : sa canonique ne porte toujours pas `page`.
  const pageForCanonical = pageNum;
  const frCanonicalUrl = `${siteUrl}/fr/galerie${buildQueryString(filters, pageForCanonical)}`;
  const canonicalUrl =
    locale === "fr" ? frCanonicalUrl : `${siteUrl}/${locale}/galerie${buildQueryString(filters)}`;

  // EN désactivé (cf. en-to-fr-redirect) → ne pas émettre l'alternate `en-US`,
  // aligné sur buildProductMetadata dans seo.ts. fr + x-default conservés.
  const languages: Record<string, string> = {
    "fr-FR": frCanonicalUrl,
    "x-default": locale === "fr" ? frCanonicalUrl : `${siteUrl}/fr/galerie`,
  };
  if (!isEnLocaleDisabled()) {
    languages["en-US"] = `${siteUrl}/en/gallery${buildQueryString(filters)}`;
  }

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: canonicalUrl,
      languages,
    },
    openGraph: {
      title,
      description,
      images: [{ url: `${siteUrl}/og/image-bank-hub.webp`, width: 1200, height: 630 }],
      locale: locale === "fr" ? "fr_FR" : "en_US",
      type: "website",
    },
    robots: {
      index: !vueSansImage,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  };
}

// ──────────────────────────────────────────────────────────
// Page Server Component
// ──────────────────────────────────────────────────────────

export default async function GalleryIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en" }>;
  searchParams: Promise<Filters>;
}) {
  const { locale } = await params;
  const filters = await searchParams;

  // G1 — validation stricte AVANT toute requête : <1, non entier et écritures
  // non canoniques (`01`, `2.5`, `+2`…) sont des 404 francs, pas des alias.
  const pageNum = parsePageNumber(filters.page);
  if (pageNum === null) notFound();

  // G9-4 — module inconnu ou valeur mal formée : 404 franc.
  if (hasUnknownFilter(filters)) notFound();

  const offset = (pageNum - 1) * PAGE_SIZE;

  const where = buildWhere(filters, locale);

  const [imagesLues, total] = await Promise.all([
    prisma.imageAsset.findMany({
      where,
      orderBy: [{ isFeatured: "desc" }, { embedCount: "desc" }, { publishedAt: "desc" }],
      skip: offset,
      take: PAGE_SIZE,
      include: { translations: { where: { languageCode: locale }, take: 1 } },
    }),
    prisma.imageAsset.count({ where }),
  ]);
  // Montants retirés à l'affichage (cartes et alt).
  const images = visuelsSansPrix(imagesLues);

  // G1 — `> dernière page` est un 404, calculé sur le compte réel. Le plancher
  // à 1 garde la page 1 valide quand la banque est vide.
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pageNum > lastPage) notFound();

  // G9-4 — vue sans image : une valeur (ville, région…) qui n'existe nulle part
  // en base est un 404 ; une valeur réelle sans image publiée reste une page
  // 200 en noindex,follow. Les valeurs valides viennent de la base elle-même
  // (même source que les images), jamais d'une liste figée : on ne met pas en
  // 404 une ville réelle.
  if (total === 0) {
    for (const { key, value } of activeFreeFilters(filters)) {
      const existe = await prisma.imageAsset.count({
        where: { [key]: value, AND: [SANS_IMAGES_RETIREES] } as Prisma.ImageAssetWhereInput,
      });
      if (existe === 0) notFound();
    }
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  // JSON-LD aligné sur la canonique auto-référencée de la page FR servie ;
  // l'URL JSON-LD EN reste inchangée.
  const pageUrl = `${siteUrl}/${locale}/galerie${buildQueryString(
    filters,
    locale === "fr" ? pageNum : undefined,
  )}`;

  const contenu = contenuEditorial(filters, pageNum, locale);
  const h1 = buildHubH1(filters, pageNum, locale);

  const graph = buildGalleryHubGraph({
    locale,
    pageUrl,
    ...(locale === "fr"
      ? { pageName: h1, pageDescription: buildHubDescription(filters, pageNum, locale) }
      : {}),
    hubModule: (["interventions", "audits", "implementations"] as const).includes(
      filters.module as "interventions" | "audits" | "implementations",
    )
      ? (filters.module as "interventions" | "audits" | "implementations")
      : null,
    totalImages: total,
    images: images.map((i) => ({
      id: i.id,
      slug: i.translations[0]?.slug ?? i.id,
      // filePath = source de vérité du contentUrl JSON-LD (cf. buildGalleryHubGraph).
      filePath: i.filePath,
      width: i.width,
      height: i.height,
      // D3 — empreinte de contenu portée par l'URL (`?v=…`), déjà en base.
      fileHash: i.fileHash,
      updatedAt: i.updatedAt,
      // Crédit et licence répétés à chaque usage de l'image (JSON-LD du hub).
      copyrightHolder: i.copyrightHolder,
      licenseType: i.licenseType,
      licenseUrl: i.licenseUrl,
      publishedAt: i.publishedAt,
      createdAt: i.createdAt,
    })),
    breadcrumb: [
      { name: locale === "fr" ? "Accueil" : "Home", url: `${siteUrl}/${locale}` },
      {
        name: locale === "fr" ? "Banque d'images" : "Image bank",
        url: `${siteUrl}/${locale}/galerie`,
      },
    ],
  });
  // FAQ visible et nœud `FAQPage` : la même liste, mot pour mot.
  const pageGraph = contenu
    ? {
        ...graph,
        "@graph": [
          ...graph["@graph"],
          buildImageFaqJsonLd({ pageUrl, locale, items: [...contenu.faq] }),
        ],
      }
    : graph;

  return (
    // GEO-123 (audit GEO/AEO 2026-08-14) — conteneur de mise en page, pas un
    // `<main>` : le layout `[locale]` en porte deja un, et deux `<main>`
    // imbriques rendent le contenu principal non identifiable.
    <div className="container mx-auto px-4 py-12">
      <script
        type="application/ld+json"
        // Un texte de la base contenant `</script>` ne doit pas fermer la balise.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pageGraph).replace(/</g, "\\u003c") }}
      />

      <header className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-gray-900">{h1}</h1>
        <p className="text-sm text-gray-500">
          {locale === "fr"
            ? `${total} image${total > 1 ? "s" : ""} libres de droits · CC BY 4.0`
            : `${total} royalty-free image${total > 1 ? "s" : ""} · CC BY 4.0`}
        </p>
      </header>

      {contenu && (
        <p className="mb-8 max-w-3xl text-base leading-relaxed text-gray-700">{contenu.intro}</p>
      )}

      {/* Filtres par catégorie */}
      <GalleryFilters locale={locale} currentModule={filters.module ?? ""} />

      {locale === "fr" && <h2 className="sr-only">{TITRES_SECTIONS.images}</h2>}
      <GalleryGrid images={images} locale={locale} />

      {/* Pagination — `rel="prev"` / `rel="next"` explicites dans le corps de
          page (G1). La page 1 n'a pas de `prev`, la dernière pas de `next`. */}
      {total > PAGE_SIZE && (
        <>
          {pageNum > 1 && <link rel="prev" href={pageHref(locale, filters, pageNum - 1)} />}
          {pageNum < lastPage && <link rel="next" href={pageHref(locale, filters, pageNum + 1)} />}
          <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-2">
            {pageNum > 1 && (
              <Link
                rel="prev"
                href={pageHref(locale, filters, pageNum - 1)}
                className="hover:border-terracotta hover:text-terracotta flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 transition-colors"
              >
                {locale === "fr" ? "Précédent" : "Previous"}
              </Link>
            )}
            {Array.from({ length: lastPage }, (_, i) => i + 1).map((p) => (
              <Link
                key={p}
                href={pageHref(locale, filters, p)}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-medium transition-colors ${pageNum === p ? "border-terracotta bg-terracotta text-white" : "hover:border-terracotta hover:text-terracotta border-gray-200 bg-white text-gray-700"}`}
                aria-current={pageNum === p ? "page" : undefined}
              >
                {p}
              </Link>
            ))}
            {pageNum < lastPage && (
              <Link
                rel="next"
                href={pageHref(locale, filters, pageNum + 1)}
                className="hover:border-terracotta hover:text-terracotta flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 transition-colors"
              >
                {locale === "fr" ? "Suivant" : "Next"}
              </Link>
            )}
          </nav>
        </>
      )}

      {contenu && (
        <>
          <HubOffres rubrique={filters.module} />
          <section className="mt-16 max-w-3xl">
            <h2 className="mb-5 text-xl font-bold text-gray-900">{TITRES_SECTIONS.faq}</h2>
            {contenu.faq.map((q) => (
              <div key={q.question} className="mb-5">
                <h3 className="mb-1 text-base font-semibold text-gray-900">{q.question}</h3>
                <p className="text-sm leading-relaxed text-gray-700">{q.answer}</p>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

// ISR 60s : galerie publique avec filtres URL — perf optimisée (P1-16 fix 2026-05-22).
// La page lit `searchParams` (module/page) donc Next.js applique le cache par variante de query.
// 60s = trade-off entre fraîcheur (nouvelles images publiées admin) et perf SSR.
export const revalidate = 60;

// ──────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────

function buildWhere(filters: Filters, locale: "fr" | "en"): Prisma.ImageAssetWhereInput {
  return {
    deletedAt: null,
    isActive: true,
    publishedAt: { not: null },
    ...(filters.module ? { module: filters.module } : {}),
    ...(filters.subModule ? { subModule: filters.subModule } : {}),
    ...(filters.targetCity ? { targetCity: filters.targetCity } : {}),
    ...(filters.targetRegion ? { targetRegion: filters.targetRegion } : {}),
    ...(filters.targetSize ? { targetSize: filters.targetSize } : {}),
    ...(filters.targetPersona ? { targetPersona: filters.targetPersona } : {}),
    ...(filters.targetSector ? { targetSector: filters.targetSector } : {}),
    ...(filters.targetTechno ? { targetTechno: filters.targetTechno } : {}),
    translations: { some: { languageCode: locale, isPublished: true } },
    // Un seul `AND` (TS1117 sinon, et le second écraserait le premier) : images
    // retirées ET Grenoble, jamais l'un sans l'autre.
    AND: [SANS_IMAGES_RETIREES, ...exclureGrenobleDuHub()],
  };
}

function pageHref(locale: "fr" | "en", filters: Filters, page: number): string {
  return `/${locale}/galerie${buildQueryString(filters, page)}`;
}

// Filtres visuels par catégorie — liens URL (SSR, SEO-friendly, 0 JS)
const FILTER_MODULES = [
  "audits",
  "implementations",
  "interventions",
  "un-a-un",
  "graphique",
  "logo",
  "proposition",
] as const;

/** L'offre liée à la rubrique passe en tête ; les autres suivent. */
const OFFRE_DE_LA_RUBRIQUE: Partial<Record<Module, CleOffre>> = {
  audits: "audit",
  interventions: "formations",
  implementations: "implementation",
  "un-a-un": "coaching",
};

function HubOffres({ rubrique }: { rubrique: string | undefined }) {
  const enTete = rubrique ? OFFRE_DE_LA_RUBRIQUE[rubrique as Module] : undefined;
  const offres = [...OFFRES_HUB].sort(
    (a, b) => Number(b.cle === enTete) - Number(a.cle === enTete),
  );
  return (
    <section className="mt-16">
      <h2 className="mb-5 text-xl font-bold text-gray-900">{TITRES_SECTIONS.offres}</h2>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {offres.map((o) => (
          <li key={o.cle} className="rounded-xl border border-gray-100 bg-white p-4">
            <Link href={o.href} className="text-terracotta text-sm font-semibold hover:underline">
              {o.nom}
            </Link>
            <p className="mt-1 text-sm text-gray-600">{o.texte}</p>
          </li>
        ))}
      </ul>
      {rubrique === "ville" && (
        <p className="mt-4">
          <Link
            href={LIEN_VILLES.href}
            className="text-terracotta text-sm font-semibold hover:underline"
          >
            {LIEN_VILLES.nom}
          </Link>
        </p>
      )}
    </section>
  );
}

function GalleryFilters({ locale, currentModule }: { locale: "fr" | "en"; currentModule: string }) {
  const base = `/${locale}/galerie`;

  const pillCn = (active: boolean) =>
    `inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
      active
        ? "border-terracotta bg-terracotta text-white"
        : "border-gray-200 bg-white text-gray-600 hover:border-terracotta hover:text-terracotta"
    }`;

  return (
    <nav
      aria-label={locale === "fr" ? "Filtrer par catégorie" : "Filter by category"}
      className="mb-8 flex flex-wrap gap-2"
    >
      <Link href={base} className={pillCn(!currentModule)}>
        {locale === "fr" ? "Toutes" : "All"}
      </Link>
      {FILTER_MODULES.map((mod) => {
        const label = isValidModule(mod) ? libellePublic(mod as Module, locale) : mod;
        return (
          <Link
            key={mod}
            href={`${base}?module=${mod}`}
            className={pillCn(currentModule === mod)}
            aria-current={currentModule === mod ? "true" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
