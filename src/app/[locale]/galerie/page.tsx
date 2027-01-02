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
import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "@/lib/og-format";
import { urlCarteParDefaut } from "@/lib/seo";
import { isEnLocaleDisabled } from "@/lib/i18n/en-to-fr-redirect";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { visuelsSansPrix } from "@/lib/galerie/retirer-prix-affiches";
import { visuelsAvecTextesFondateur } from "@/content/galerie/textes-photos-fondateur";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { SANS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";
import {
  MENTION_LOGO_DROITS_RESERVES,
  THEMES,
  THEME_DES_IMAGES,
  VITRINES,
} from "@/content/galerie/classement";
import { SectionTheme } from "@/components/galerie/SectionTheme";
import { SommaireThemes } from "@/components/galerie/SommaireThemes";
import {
  libelleVille,
  nomRegion,
  regionDeImage,
  villesParRegion,
} from "@/lib/galerie/villes-par-region";
import { buildGalleryHubGraph } from "@/server/image-bank/services/image-jsonld-graph.service";
import { buildImageFaqJsonLd } from "@/server/image-bank/services/image-faq.service";
import { isValidModule, type Module } from "@/server/image-bank/taxonomy";
import {
  FILTER_KEYS,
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
  vueIndexable,
} from "./filtres";
import {
  type CleOffre,
  HUB_GENERAL_FR,
  INTROS_SECTIONS_FR,
  LIEN_VILLES,
  OFFRES_HUB,
  TITRES_SECTIONS,
  MENTION_SANS_LICENCE_IA,
} from "./hub-contenu";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { idsFichesNoindex } from "@/server/image-bank/fiches-noindex";
import { SLUGS_IMAGES_IA } from "@/content/galerie/images-ia";
import { SLUGS_PHOTOS_FONDATEUR } from "@/content/galerie/photos-fondateur";
import {
  LICENCE_DROITS_RESERVES_PRESSE,
  LICENCE_TOUS_DROITS_RESERVES,
} from "@/server/image-bank/droits-reserves";
import { APERCUS_LARGES } from "@/lib/seo/apercus-larges";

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
      where: await whereDeVue(filters, locale),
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

  const meta: Metadata = {
    title: { absolute: title },
    description,
    alternates: {
      canonical: canonicalUrl,
      languages,
    },
    openGraph: {
      url: canonicalUrl,
      title,
      description,
      images: [
        { url: urlCarteParDefaut("/galerie"), width: OG_IMAGE_LARGEUR, height: OG_IMAGE_HAUTEUR },
      ],
      locale: locale === "fr" ? "fr_FR" : "en_US",
      type: "website",
    },
    robots: {
      // Seules les vues avec leur propre texte s'indexent (`vueIndexable`) ; les autres
      // restent servies, en `noindex,follow`, pour ne casser aucun lien.
      index: !vueSansImage && vueIndexable(filters),
      follow: true,
      // Grands aperçus complets pour les seules vues indexables ; en `noindex`, rien de plus qu'avant.
      ...(!vueSansImage && vueIndexable(filters)
        ? APERCUS_LARGES
        : { "max-image-preview": "large", "max-snippet": -1 }),
    },
  };
  // Refonte 2027 : seuls le title et la description du hub nu changent (fiche SEO) ; canonique, hreflang et
  // robots restent ceux de l'ancienne page. Clé encore « ancienne » = aperçu admin : noindex, nofollow.
  if (await pageNouvelle("galerie", locale)) {
    const { metaHubNu2027 } = await import("./_v2027/meta-2027");
    return avecApercu("galerie", isBareHub(filters, pageNum) ? metaHubNu2027(meta) : meta);
  }
  return meta;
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

  // L6 (décision du fondateur) — le hub nu n'a plus de liste paginée : chaque image est rangée
  // dans une vue « voir tout » qui a sa propre canonique. `?page=N` sans filtre → 301 vers le hub.
  if (locale === "fr" && filters.page !== undefined && !FILTER_KEYS.some((k) => filters[k])) {
    permanentRedirect("/fr/galerie");
  }

  // L4 — hub nu FR : des sections par thème, pas une grille paginée.
  if (locale === "fr" && isBareHub(filters, pageNum)) {
    return pageHubEnSections(locale);
  }

  const offset = (pageNum - 1) * PAGE_SIZE;

  const where = await whereDeVue(filters, locale);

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
  const images = visuelsAvecTextesFondateur(visuelsSansPrix(imagesLues));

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
  const niveau3 = libelleNiveau3(filters, locale);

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
    images: images.map(versHubImage),
    breadcrumb: [
      { name: locale === "fr" ? "Accueil" : "Home", url: `${siteUrl}/${locale}` },
      {
        name: locale === "fr" ? "Banque d'images" : "Image bank",
        url: `${siteUrl}/${locale}/galerie`,
      },
      // Troisième niveau : le thème, la région ou la rubrique de la vue (page 1 de la vue).
      ...(niveau3
        ? [{ name: niveau3, url: `${siteUrl}/${locale}/galerie${buildQueryString(filters)}` }]
        : []),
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

  if (await pageNouvelle("galerie", locale)) {
    const { CorpsGalerie2027 } = await import("./_v2027/Corps");
    const nom = niveau3 ?? null;
    return (
      <CorpsGalerie2027
        h1={h1}
        bref={
          contenu?.intro ??
          `${total} image${total > 1 ? "s" : ""} de la banque d’images d’Axion-IA.com. Licence CC BY 4.0, hors logos et images réservées. ${MENTION_SANS_LICENCE_IA}`
        }
        nbImages={total}
        {...(filters.module === "logo" ? { mention: MENTION_LOGO_DROITS_RESERVES } : {})}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Banque d’images", href: "/galerie" },
          ...(nom ? [{ nom, href: `/galerie${buildQueryString(filters, pageNum)}` }] : []),
        ]}
        rubriques={rubriquesCourantes(filters)}
        images={images}
        pagination={{
          page: pageNum,
          derniere: lastPage,
          href: (n) => pageHref(locale, filters, n),
        }}
        faq={contenu ? contenu.faq.map((q) => ({ q: q.question, r: q.answer })) : null}
        offres={offresTriees(filters.module)}
        graphe={noeudsSansFilNiFaq(pageGraph)}
        maj={plusRecente(images)}
      />
    );
  }

  return (
    // GEO-123 (audit GEO/AEO 2026-08-14) — conteneur de mise en page, pas un
    // `<main>` : le layout `[locale]` en porte deja un, et deux `<main>`
    // imbriques rendent le contenu principal non identifiable.
    <div className="container mx-auto px-4 py-12">
      <script
        type="application/ld+json"
        // Un texte de la base contenant `</script>` ne doit pas fermer la balise.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageGraph).replace(/</g, "\\u003c"),
        }}
      />

      {niveau3 && (
        <nav aria-label={locale === "fr" ? "Fil d'Ariane" : "Breadcrumb"} className="mb-4">
          <ol className="flex flex-wrap items-center gap-2 text-base text-gray-600">
            <li>
              <Link href={`/${locale}`} className="hover:underline">
                {locale === "fr" ? "Accueil" : "Home"}
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <Link href={`/${locale}/galerie`} className="hover:underline">
                {locale === "fr" ? "Banque d'images" : "Image bank"}
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page">{niveau3}</li>
          </ol>
        </nav>
      )}

      <header className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-gray-900">{h1}</h1>
        <p className="text-base text-gray-500">
          {filters.module === "logo"
            ? MENTION_LOGO_DROITS_RESERVES
            : locale === "fr"
              ? `${total} image${total > 1 ? "s" : ""} · licence CC BY 4.0, hors logos et images réservées. ${MENTION_SANS_LICENCE_IA}`
              : `${total} image${total > 1 ? "s" : ""} · CC BY 4.0 license, excluding logos, reserved-rights and AI-made images`}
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
                className="hover:border-terracotta hover:text-terracotta flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-base font-medium text-gray-700 transition-colors"
              >
                {locale === "fr" ? "Précédent" : "Previous"}
              </Link>
            )}
            {Array.from({ length: lastPage }, (_, i) => i + 1).map((p) => (
              <Link
                key={p}
                href={pageHref(locale, filters, p)}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border text-base font-medium transition-colors ${pageNum === p ? "border-terracotta bg-terracotta text-white" : "hover:border-terracotta hover:text-terracotta border-gray-200 bg-white text-gray-700"}`}
                aria-current={pageNum === p ? "page" : undefined}
              >
                {p}
              </Link>
            ))}
            {pageNum < lastPage && (
              <Link
                rel="next"
                href={pageHref(locale, filters, pageNum + 1)}
                className="hover:border-terracotta hover:text-terracotta flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-base font-medium text-gray-700 transition-colors"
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
                <p className="text-base leading-relaxed text-gray-700">{q.answer}</p>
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

/** Slugs rangés dans une tâche de la mise en place (liste fermée de `classement.ts`). */
function slugsDuTheme(theme: string): string[] {
  return Object.entries(THEME_DES_IMAGES)
    .filter(([, cle]) => cle === theme)
    .map(([slug]) => slug);
}

/** `where` d'une vue ; `idsRegion` = images de villes de la région demandée (vue `region`). */
function buildWhere(
  filters: Filters,
  locale: "fr" | "en",
  idsNoindex: string[],
  idsRegion?: string[],
): Prisma.ImageAssetWhereInput {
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
    AND: [
      SANS_IMAGES_RETIREES,
      // Décision du fondateur : les images masquées (noindex) quittent les sections, les vues
      // « voir tout » et le JSON-LD du hub. Leur fiche reste en ligne ; rien n'est supprimé.
      SANS_IMAGES_MASQUEES,
      // Aucune fiche `noindex` n'est liée depuis une liste (même règle que la page).
      { id: { notIn: idsNoindex } },
      ...(filters.theme
        ? [
            {
              translations: {
                some: { languageCode: locale, slug: { in: slugsDuTheme(filters.theme) } },
              },
            },
          ]
        : []),
      ...(idsRegion ? [{ id: { in: idsRegion } }] : []),
    ],
  };
}

/** `where` complet d'une vue, région comprise (table ville → région, jamais `targetRegion`). */
async function whereDeVue(
  filters: Filters,
  locale: "fr" | "en",
): Promise<Prisma.ImageAssetWhereInput> {
  const idsNoindex = await idsFichesNoindex(locale);
  if (!filters.region) return buildWhere(filters, locale, idsNoindex);
  const villes = await prisma.imageAsset.findMany({
    where: buildWhere({ module: "ville" }, locale, idsNoindex),
    select: {
      id: true,
      module: true,
      targetCity: true,
      geoPlacename: true,
      translations: { where: { languageCode: locale }, take: 1, select: { slug: true } },
    },
  });
  const ids = villes
    .filter(
      (v) =>
        regionDeImage({
          slug: v.translations[0]?.slug ?? "",
          module: v.module,
          targetCity: v.targetCity,
          geoPlacename: v.geoPlacename,
        }) === filters.region,
    )
    .map((v) => v.id);
  return buildWhere(filters, locale, idsNoindex, ids);
}

/** Dernier niveau du fil d'Ariane (vue filtrée) : thème, région ou rubrique. */
function libelleNiveau3(filters: Filters, locale: "fr" | "en"): string | null {
  if (!filters.module || !isValidModule(filters.module)) return null;
  if (filters.theme) return THEMES.find((t) => t.theme === filters.theme)?.titre ?? null;
  if (filters.region) return nomRegion(filters.region);
  return libellePublic(filters.module as Module, locale);
}

/** Image lue avec sa traduction (contrat de `GalleryGrid`). */
type ImageLue = Prisma.ImageAssetGetPayload<{ include: { translations: true } }>;

function versHubImage(i: ImageLue) {
  return {
    id: i.id,
    slug: i.translations[0]?.slug ?? i.id,
    slugCanonique: i.slug,
    // filePath = source de vérité du contentUrl JSON-LD (cf. buildGalleryHubGraph).
    filePath: i.filePath,
    // `name` et `thumbnailUrl` de l'ImageObject de la liste (vignette absente = propriété omise).
    title: i.translations[0]?.title ?? null,
    thumbnailPath: i.thumbnailPath,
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
    module: i.module,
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

// ──────────────────────────────────────────────────────────
// Hub nu en sections (lot L4 + L5)
// ──────────────────────────────────────────────────────────

const libelleToutVoir = (n: number): string => (n > 1 ? `Voir les ${n} images` : "Voir l'image");

/** Ajoute une condition au `AND` d'un `where` de `buildWhere`. */
function avec(
  base: Prisma.ImageAssetWhereInput,
  extra: Prisma.ImageAssetWhereInput,
): Prisma.ImageAssetWhereInput {
  return { ...base, AND: [...(base.AND as Prisma.ImageAssetWhereInput[]), extra] };
}

async function pageHubEnSections(locale: "fr" | "en") {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const base = await whereDeVue({}, locale);
  const slugsVitrines = THEMES.flatMap((t) => [...(VITRINES[t.cle] ?? [])]);
  const avecTraduction = {
    translations: { where: { languageCode: locale }, take: 1 },
  } as const;

  // Trois requêtes en parallèle : les vitrines, les décomptes par rubrique, la mise en place
  // (slugs seuls, pour compter par tâche) ; plus les images de villes (L5).
  const [vitrinesLues, parModule, miseEnPlace, villesLues, nbNonLibres] = await Promise.all([
    prisma.imageAsset.findMany({
      where: avec(base, {
        translations: { some: { languageCode: locale, slug: { in: slugsVitrines } } },
      }),
      include: avecTraduction,
    }),
    prisma.imageAsset.groupBy({ by: ["module"], where: base, _count: { _all: true } }),
    prisma.imageAsset.findMany({
      where: { ...base, module: "implementations" },
      select: {
        translations: { where: { languageCode: locale }, take: 1, select: { slug: true } },
      },
    }),
    prisma.imageAsset.findMany({
      where: { ...base, module: "ville" },
      include: avecTraduction,
    }),
    // Images hors logos sans licence libre, quoi que dise la base : réservées (dont les photos du
    // fondateur) ou faites par IA (aucune licence annoncée).
    prisma.imageAsset.count({
      where: avec(base, {
        module: { not: "logo" },
        OR: [
          { licenseType: { in: [LICENCE_TOUS_DROITS_RESERVES, LICENCE_DROITS_RESERVES_PRESSE] } },
          { slug: { in: [...SLUGS_PHOTOS_FONDATEUR, ...SLUGS_IMAGES_IA] } },
          { translations: { some: { slug: { in: [...SLUGS_IMAGES_IA] } } } },
        ],
      }),
    }),
  ]);

  const nbParModule = new Map<string, number>(
    (parModule ?? []).map((g) => [g.module ?? "", g._count._all] as const),
  );
  const total = [...nbParModule.values()].reduce((a, b) => a + b, 0);
  // Ni les logos d'Axion IA, ni les images réservées, ni celles faites par IA ne sont comptées libres.
  const totalLibres = total - (nbParModule.get("logo") ?? 0) - (nbNonLibres ?? 0);
  const nbParTheme = new Map<string, number>();
  for (const img of miseEnPlace ?? []) {
    const cle = THEME_DES_IMAGES[img.translations[0]?.slug ?? ""];
    if (cle) nbParTheme.set(cle, (nbParTheme.get(cle) ?? 0) + 1);
  }

  const parSlug = new Map(
    visuelsAvecTextesFondateur(visuelsSansPrix(vitrinesLues ?? [])).map(
      (i) => [i.translations[0]?.slug ?? "", i] as const,
    ),
  );
  const vitrinesDe = (cle: string) =>
    (VITRINES[cle] ?? []).flatMap((slug) => parSlug.get(slug) ?? []);

  const villes = visuelsSansPrix(villesLues ?? []);
  const villesParSlug = new Map(villes.map((i) => [i.translations[0]?.slug ?? "", i] as const));
  const regions = villesParRegion(
    villes.map((i) => ({
      slug: i.translations[0]?.slug ?? "",
      targetCity: i.targetCity,
      geoPlacename: i.geoPlacename,
      module: i.module,
    })),
  );

  const urlVue = (f: Filters) => `/${locale}/galerie${buildQueryString(f)}`;
  let prioriteDonnee = false;
  const priorite = (nbImages: number): boolean => {
    if (prioriteDonnee || nbImages === 0) return false;
    prioriteDonnee = true;
    return true;
  };

  type Section = { id: string; niveau: 2 | 3; titre: string; element: React.ReactNode };
  const sectionsJsonLd: Array<{
    name: string;
    url: string;
    images: ReturnType<typeof versHubImage>[];
  }> = [];
  const section = (args: {
    id: string;
    niveau: 2 | 3;
    titre: string;
    cle: string;
    filtres: Filters;
    total: number;
  }): Section => {
    const images = vitrinesDe(args.cle);
    if (images.length > 0) {
      sectionsJsonLd.push({
        name: args.titre,
        url: `${siteUrl}${urlVue(args.filtres)}`,
        images: images.map(versHubImage),
      });
    }
    return {
      id: args.id,
      niveau: args.niveau,
      titre: args.titre,
      element: (
        <SectionTheme
          key={args.id}
          id={args.id}
          niveau={args.niveau}
          titre={args.titre}
          intro={INTROS_SECTIONS_FR[args.cle]}
          images={images}
          total={args.total}
          hrefToutVoir={urlVue(args.filtres)}
          libelleToutVoir={libelleToutVoir(args.total)}
          locale={locale}
          premiereImagePrioritaire={priorite(images.length)}
        />
      ),
    };
  };

  const rubriques = THEMES.filter((t) => t.module !== "implementations" && t.module !== "ville");
  const taches = THEMES.filter((t) => t.module === "implementations");
  const elements: Array<{ id: string; titre: string; noeud: React.ReactNode }> = [];

  const rubriquesAvant = rubriques.filter((t) =>
    ["interventions", "audits", "un-a-un"].includes(t.module),
  );
  const rubriquesApres = rubriques.filter((t) => !rubriquesAvant.includes(t));
  const rubrique = (t: (typeof THEMES)[number]) => {
    const sec = section({
      id: t.cle,
      niveau: 2,
      titre: t.titre,
      cle: t.cle,
      filtres: { module: t.module },
      total: nbParModule.get(t.module) ?? 0,
    });
    elements.push({ id: sec.id, titre: sec.titre, noeud: sec.element });
  };
  rubriquesAvant.forEach(rubrique);

  // Mise en place sur mesure : un H2, puis un H3 par tâche.
  const tachesSections = taches.map((t) =>
    section({
      id: t.cle,
      niveau: 3,
      titre: t.titre,
      cle: t.cle,
      filtres: { module: t.module, theme: t.theme as string },
      total: nbParTheme.get(t.theme as string) ?? 0,
    }),
  );
  elements.push({
    id: "mise-en-place",
    titre: "Mise en place sur mesure",
    noeud: (
      <section
        key="mise-en-place"
        id="mise-en-place"
        aria-labelledby="mise-en-place-titre"
        className="mt-14"
      >
        <h2 id="mise-en-place-titre" className="mb-3 scroll-mt-24 text-2xl font-bold text-gray-900">
          {TITRES_SECTIONS.miseEnPlace}
        </h2>
        <p className="mb-2">
          <Link
            href={urlVue({ module: "implementations" })}
            className="text-terracotta text-base font-semibold hover:underline"
          >
            {libelleToutVoir(nbParModule.get("implementations") ?? 0)}
          </Link>
        </p>
        {tachesSections.map((t) => t.element)}
      </section>
    ),
  });

  rubriquesApres.forEach(rubrique);

  // Villes rangées par région (L5), Grenoble comprise.
  elements.push({
    id: "villes",
    titre: TITRES_SECTIONS.villes,
    noeud: (
      <section key="villes" id="villes" aria-labelledby="villes-titre" className="mt-14">
        <h2 id="villes-titre" className="mb-3 scroll-mt-24 text-2xl font-bold text-gray-900">
          {TITRES_SECTIONS.villes}
        </h2>
        <p className="mb-2 max-w-3xl text-base leading-relaxed text-gray-700">
          {INTROS_SECTIONS_FR.villes}
        </p>
        {regions.map((r) => {
          const vignette = r.vignette ? villesParSlug.get(r.vignette) : undefined;
          const nb = r.villes.reduce((a, v) => a + v.nbImages, 0);
          const titre = r.nom;
          if (vignette) {
            sectionsJsonLd.push({
              name: titre,
              url: `${siteUrl}${urlVue({ module: "ville", region: r.region })}`,
              images: [versHubImage(vignette)],
            });
          }
          return (
            <section
              key={r.region}
              id={`ville-${r.region}`}
              aria-labelledby={`ville-${r.region}-titre`}
              className="mt-8"
            >
              <h3
                id={`ville-${r.region}-titre`}
                className="mb-3 scroll-mt-24 text-xl font-bold text-gray-900"
              >
                {titre}
              </h3>
              <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-base text-gray-700">
                {r.villes.map((v) => (
                  <li key={v.slugVille}>
                    <Link
                      href={`/${locale}/galerie/${v.ficheSlug}`}
                      className="text-terracotta hover:underline"
                    >
                      {libelleVille(v)}
                    </Link>
                  </li>
                ))}
              </ul>
              {vignette && (
                <GalleryGrid
                  images={[vignette]}
                  locale={locale}
                  variant="section"
                  firstImagePriority={false}
                />
              )}
              <p className="mt-4">
                <Link
                  href={urlVue({ module: "ville", region: r.region })}
                  className="text-terracotta text-base font-semibold hover:underline"
                >
                  {libelleToutVoir(nb)}
                </Link>
              </p>
            </section>
          );
        })}
      </section>
    ),
  });

  const pageUrl = `${siteUrl}/${locale}/galerie`;
  const contenu = contenuEditorial({}, 1, locale) ?? HUB_GENERAL_FR;
  const h1 = buildHubH1({}, 1, locale);
  const graph = buildGalleryHubGraph({
    locale,
    pageUrl,
    pageName: h1,
    pageDescription: buildHubDescription({}, 1, locale),
    hubModule: null,
    totalImages: total,
    images: [],
    sections: sectionsJsonLd,
    breadcrumb: [
      { name: "Accueil", url: `${siteUrl}/${locale}` },
      { name: "Banque d'images", url: pageUrl },
    ],
  });
  const pageGraph = {
    ...graph,
    "@graph": [
      ...graph["@graph"],
      buildImageFaqJsonLd({ pageUrl, locale, items: [...contenu.faq] }),
    ],
  };

  if (await pageNouvelle("galerie", locale)) {
    const { CorpsGalerie2027 } = await import("./_v2027/Corps");
    const { BREF_GALERIE_2027, FAQ_GALERIE_2027, H1_GALERIE_2027 } =
      await import("./_v2027/contenu-2027");
    const imagesHub = [
      ...new Map(
        THEMES.filter((t) => t.module !== "ville")
          .flatMap((t) => vitrinesDe(t.cle))
          .map((i) => [i.id, i] as const),
      ).values(),
    ];
    return (
      <CorpsGalerie2027
        h1={H1_GALERIE_2027}
        bref={BREF_GALERIE_2027}
        nbImages={totalLibres}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Banque d’images", href: "/galerie" },
        ]}
        rubriques={rubriquesCourantes({})}
        images={imagesHub}
        themes={taches.map((t) => ({
          nom: t.titre,
          href: urlVue({ module: t.module, theme: t.theme as string }),
        }))}
        regions={regions.map((r) => {
          const vignette = r.vignette ? villesParSlug.get(r.vignette) : undefined;
          return {
            nom: r.nom,
            href: urlVue({ module: "ville", region: r.region }),
            villes: r.villes.map((v) => ({
              nom: libelleVille(v),
              href: `/${locale}/galerie/${v.ficheSlug}`,
            })),
            ...(vignette ? { vignette } : {}),
          };
        })}
        introVilles={INTROS_SECTIONS_FR.villes}
        faq={[...FAQ_GALERIE_2027]}
        offres={offresTriees(undefined)}
        graphe={noeudsSansFilNiFaq(pageGraph)}
        maj={plusRecente(imagesHub)}
      />
    );
  }

  return (
    <div className="container mx-auto px-4 py-12">
      <script
        type="application/ld+json"
        // Un texte de la base contenant `</script>` ne doit pas fermer la balise.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageGraph).replace(/</g, "\\u003c"),
        }}
      />

      <header className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-gray-900">{h1}</h1>
        <p className="text-base text-gray-600">
          {`${totalLibres} image${totalLibres > 1 ? "s" : ""} · licence CC BY 4.0, hors logos et images réservées. ${MENTION_SANS_LICENCE_IA}`}
        </p>
      </header>

      <p className="mb-8 max-w-3xl text-base leading-relaxed text-gray-700">{contenu.intro}</p>

      <SommaireThemes
        libelle={TITRES_SECTIONS.parcourir}
        entrees={elements.map((e) => ({ id: e.id, titre: e.titre }))}
      />

      {elements.map((e) => e.noeud)}

      <HubOffres rubrique={undefined} />
      <section className="mt-16 max-w-3xl">
        <h2 className="mb-5 text-xl font-bold text-gray-900">{TITRES_SECTIONS.faq}</h2>
        {contenu.faq.map((q) => (
          <div key={q.question} className="mb-5">
            <h3 className="mb-1 text-base font-semibold text-gray-900">{q.question}</h3>
            <p className="text-base leading-relaxed text-gray-700">{q.answer}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

/** L'offre liée à la rubrique passe en tête ; les autres suivent. */
const OFFRE_DE_LA_RUBRIQUE: Partial<Record<Module, CleOffre>> = {
  audits: "audit",
  interventions: "formations",
  implementations: "implementation",
  "un-a-un": "coaching",
};

/** Offres liées, celle de la rubrique en tête (même règle que `HubOffres`). */
function offresTriees(rubrique: string | undefined) {
  const enTete = rubrique ? OFFRE_DE_LA_RUBRIQUE[rubrique as Module] : undefined;
  return [...OFFRES_HUB].sort((a, b) => Number(b.cle === enTete) - Number(a.cle === enTete));
}

/** Pastilles de rubriques de la version 2027 : mêmes liens que l'ancien filtre. */
function rubriquesCourantes(filters: Filters) {
  return FILTER_MODULES.map((mod) => ({
    nom: isValidModule(mod) ? libellePublic(mod as Module, "fr") : mod,
    href: `/fr/galerie?module=${mod}`,
    courant: filters.module === mod,
  }));
}

/** Nœuds du graphe de l'ancienne page, sans le fil d'Ariane ni la FAQ (émis par les composants visibles), ni l'entité du site. */
function noeudsSansFilNiFaq(graph: {
  "@graph": ReadonlyArray<unknown>;
}): Record<string, unknown>[] {
  // Organization et WebSite : déjà déclarés par le layout, sous les mêmes `@id`.
  const retires = new Set(["BreadcrumbList", "FAQPage", "Organization", "WebSite"]);
  return (graph["@graph"] as Record<string, unknown>[]).filter(
    (n) => !retires.has(n["@type"] as string),
  );
}

function plusRecente(images: ReadonlyArray<{ updatedAt: Date }>): Date | null {
  let max: Date | null = null;
  for (const i of images) if (!max || i.updatedAt > max) max = i.updatedAt;
  return max;
}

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
            <Link href={o.href} className="text-terracotta text-base font-semibold hover:underline">
              {o.nom}
            </Link>
            <p className="mt-1 text-base text-gray-600">{o.texte}</p>
          </li>
        ))}
      </ul>
      {rubrique === "ville" && (
        <p className="mt-4">
          <Link
            href={LIEN_VILLES.href}
            className="text-terracotta text-base font-semibold hover:underline"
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
    `inline-flex items-center rounded-full border px-3.5 py-1.5 text-base font-medium transition-colors whitespace-nowrap ${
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
