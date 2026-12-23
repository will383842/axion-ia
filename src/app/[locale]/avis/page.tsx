/**
 * Hub /avis — Avis clients Axion-IA.com (CollectionPage indexable).
 *
 * Full server component, 0 JS (filtres via searchParams). ISR 1h. Toutes les
 * données filtrent `status = "published"` (barrière de modération).
 *
 * JSON-LD : CollectionPage + ItemList + Organization/AggregateRating (gaté ≥5) +
 * FAQPage (FaqBlock) + BreadcrumbList (Breadcrumbs). Speakable via AnswerCard.
 *
 * SEO faceted-nav : les combinaisons de filtres (?note=&service=…) sont
 * canonicalisées vers /avis propre + noindex (évite le crawl trap). Les facettes
 * curées (/avis/ville|secteur|service|departement) restent indexables.
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import Image from "next/image";
import { PenLine, Star, MapPin, ShieldCheck, BadgeCheck, Scale } from "lucide-react";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Link } from "@/i18n/navigation";
import { FaqBlock } from "@/components/sections/FaqBlock";
import { AnswerCard } from "@/components/marketing/AnswerCard";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { Cta } from "@/components/marketing/Cta";
import { QualiopiBadge } from "@/components/qualiopi/QualiopiBadge";
import { FinancingBadges } from "@/components/qualiopi/FinancingBadges";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { cn } from "@/lib/utils";
import { SERVICE_VISUAL, ACCENT_CLASSES } from "@/content/services-visual";
import type { ServiceId } from "@/content/services";
import {
  buildProductMetadata,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
  SITE_URL,
} from "@/lib/seo";
import {
  getPublishedReviews,
  getAggregateRating,
  getOffreFacets,
  getSectorFacets,
  getCityFacets,
  getDepartmentFacets,
  type ReviewFilters,
} from "@/server/reviews/queries";
import { orgAggregateJsonLd } from "@/server/reviews/jsonld";
import { ReviewCard } from "@/components/reviews/ReviewCard";
import { ReviewFilters as ReviewFiltersBar } from "@/components/reviews/ReviewFilters";
import { RatingBreakdown } from "@/components/reviews/RatingBreakdown";
import { ReviewQrCta } from "@/components/reviews/ReviewQrCta";
import { REVIEWS_PAGE_SIZE, FACET_MIN_COUNT, noteGlobaleAffichable } from "@/lib/reviews/config";
import { isOffre, getOffre } from "@/lib/reviews/offres";
import { offreDepuisAncienSlug, slugFacetteOffre } from "@/lib/reviews/offre-avis";
import { isClientSectorSlug, clientSectorLabel, getClientSector } from "@/content/sectors";
import { avisPublies } from "@/server/reviews/presence";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export const revalidate = 3600;

const FAQ_ITEMS = [
  {
    id: "verification",
    question: "Les avis clients Axion-IA.com sont-ils vérifiés ?",
    answer:
      "Oui. Chaque avis est déposé via un formulaire, puis contrôlé manuellement par notre équipe (authenticité, cohérence) avant toute publication. Les avis reçus après une invitation liée à une vraie prestation portent un badge « Expérience vérifiée ». Les règles complètes sont sur la page « Comment nous contrôlons les avis ».",
  },
  {
    id: "negatifs",
    question: "Publiez-vous aussi les avis négatifs ?",
    answer:
      "Oui. Nous publions les avis positifs comme négatifs. La modération sert à écarter les faux avis ou contenus illégaux, jamais à masquer une note basse. Les avis s'affichent du plus récent au plus ancien, sans tri sur la note.",
  },
  {
    id: "note-globale",
    question: "Comment est calculée la note globale ?",
    answer:
      "La note globale est la moyenne des notes de tous les avis publiés, sur une échelle de 1 à 5. Elle n'est affichée en donnée structurée qu'à partir de 5 avis publiés.",
  },
  {
    id: "deposer",
    question: "Comment laisser un avis sur Axion-IA.com ?",
    answer:
      "Rendez-vous sur la page « Déposer un avis », attribuez une note, décrivez votre expérience (contexte, résultats) et validez. Votre avis sera publié après vérification.",
  },
  {
    id: "photo",
    question: "Peut-on ajouter une photo à son avis client ?",
    answer:
      "Oui, c'est optionnel : vous pouvez joindre un portrait ou un logo d'entreprise au moment du dépôt. Sans photo, un avatar de marque est généré automatiquement. Seules les données que vous consentez à publier sont affichées.",
  },
  {
    id: "partout",
    question: "Axion-IA.com a-t-il des avis clients partout en France ?",
    answer:
      "Oui. Nos clients sont répartis dans toute la France — Lyon, Paris, Bordeaux, Marseille, Toulouse et bien d'autres. Vous pouvez filtrer les avis par ville, département, secteur d'activité ou service.",
  },
];

/** Clé de facette d'offre (avis) → id de service SSOT (icône + couleur d'accent). */
const AVIS_KEY_TO_SERVICE_ID: Record<string, ServiceId> = {
  audit: "audit",
  formation: "formations",
  implementation: "implementation",
  transformation: "implementation",
  un_a_un: "unAUn",
  site_web: "sitesWeb",
};

function toFilters(sp: Record<string, string | undefined>): {
  filters: ReviewFilters;
  hasActiveFilter: boolean;
} {
  const filters: ReviewFilters = { pageSize: REVIEWS_PAGE_SIZE };
  let active = false;
  if (sp.note && /^[1-5]$/.test(sp.note)) {
    filters.rating = parseInt(sp.note, 10);
    active = true;
  }
  // `service` = valeur d'offre ; les anciens liens (valeur d'ancienne ligne) sont reconnus.
  const offre = sp.service
    ? isOffre(sp.service)
      ? sp.service
      : offreDepuisAncienSlug(sp.service)
    : undefined;
  if (offre) {
    filters.offre = offre;
    active = true;
  }
  if (sp.secteur && isClientSectorSlug(sp.secteur)) {
    filters.clientSector = sp.secteur;
    active = true;
  }
  if (sp.q && sp.q.trim()) {
    filters.search = sp.q.trim();
    active = true;
  }
  // Aucun tri éditorial : toujours chronologique (anciens liens `?tri=` ignorés).
  filters.sort = "recent";
  filters.page = sp.page ? Math.max(1, parseInt(sp.page, 10) || 1) : 1;
  if (filters.page > 1) active = true;
  return { filters, hasActiveFilter: active };
}

function prettifyCity(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const sp = await searchParams;
  const { hasActiveFilter } = toFilters(sp);
  // Aucun avis affiché : la page répond 200 mais n'est pas indexée (absente des sitemaps).
  const aucunAvis = !(await avisPublies());
  if (await pageNouvelle("avis", locale)) {
    const { metaHub2027 } = await import("./_v2027/meta-2027");
    const m = await metaHub2027(hasActiveFilter);
    return avecApercu("avis", aucunAvis ? { ...m, robots: { index: false, follow: true } } : m);
  }
  const meta = await buildProductMetadata({
    locale,
    path: "/avis",
    title: "Avis clients Axion-IA.com · Retours d'expérience",
    description:
      "Découvrez les avis clients d'Axion-IA.com : retours d'expérience réels sur nos audits, formations, implémentations et accompagnements IA, partout en France.",
    alternates: { fr: "/avis", en: "/avis" },
  });
  // Faceted-nav : les combinaisons de filtres sont noindex + canonical vers /avis.
  if (hasActiveFilter || aucunAvis) {
    return { ...meta, robots: { index: false, follow: true } };
  }
  return meta;
}

export default async function AvisHubPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Règle automatique (src/content/preuves-sociales.ts) : tant qu'aucun avis n'est
  // affiché, la page répond 200 avec un état vide (aucune 404 sur le site). Rendue en
  // ISR (revalidate), elle affiche les avis seule dès qu'ils sont publiés.
  if (!(await avisPublies())) {
    const { CorpsHubVide2027 } = await import("./_v2027/CorpsHubVide");
    return <CorpsHubVide2027 />;
  }
  const sp = await searchParams;
  const { filters } = toFilters(sp);

  const [reviews, aggBrut, serviceFacets, sectorFacets, cityFacets, deptFacets] = await Promise.all(
    [
      getPublishedReviews(filters),
      getAggregateRating(),
      getOffreFacets(),
      getSectorFacets(),
      getCityFacets(),
      getDepartmentFacets(),
    ],
  );

  // Note globale seulement à partir de 5 avis publiés (preuves-sociales.ts).
  const agg = noteGlobaleAffichable(aggBrut);
  const totalPages = Math.max(1, Math.ceil(reviews.total / reviews.pageSize));
  const orgAgg = orgAggregateJsonLd(agg);

  if (await pageNouvelle("avis", locale)) {
    const { CorpsHub2027 } = await import("./_v2027/CorpsHub");
    const facettes = (liste: typeof serviceFacets) =>
      liste.filter((f) => f.count >= FACET_MIN_COUNT).map((f) => ({ key: f.key, count: f.count }));
    return (
      <CorpsHub2027
        avis={reviews.items}
        total={reviews.total}
        totalPublies={aggBrut?.reviewCount ?? reviews.total}
        page={reviews.page}
        pages={totalPages}
        agg={agg}
        services={facettes(serviceFacets.filter((f) => isOffre(f.key)))}
        secteurs={facettes(sectorFacets.filter((f) => isClientSectorSlug(f.key)))}
        villes={facettes(cityFacets).slice(0, 24)}
        departements={facettes(deptFacets).slice(0, 24)}
        filtres={{
          ...(sp.note ? { note: sp.note } : {}),
          ...(sp.service ? { service: sp.service } : {}),
          ...(sp.secteur ? { secteur: sp.secteur } : {}),
          ...(sp.q ? { q: sp.q } : {}),
        }}
      />
    );
  }

  const collectionJsonLd = buildCollectionPageJsonLd({
    locale,
    path: "/avis",
    name: "Avis clients Axion-IA.com",
    description:
      "Retours d'expérience clients sur les services IA d'Axion-IA.com (audit, formation, implémentation, accompagnement, sites web augmentés).",
  });

  const itemListJsonLd =
    reviews.items.length > 0
      ? buildItemListJsonLd({
          locale,
          path: "/avis",
          name: "Avis clients Axion-IA.com",
          items: reviews.items.map((r, i) => ({
            position: i + 1,
            name: r.title ?? `Avis de ${r.authorFirstName} ${r.authorLastInitial}`,
            url: `${SITE_URL}/${locale}/avis/${r.slug}`,
          })),
        })
      : null;

  const topServices = serviceFacets.filter((f) => f.count >= FACET_MIN_COUNT && isOffre(f.key));
  const topSectors = sectorFacets.filter(
    (f) => f.count >= FACET_MIN_COUNT && isClientSectorSlug(f.key),
  );
  const topCities = cityFacets.filter((f) => f.count >= FACET_MIN_COUNT).slice(0, 24);
  const topDepts = deptFacets.filter((f) => f.count >= FACET_MIN_COUNT).slice(0, 24);

  // Préserve les filtres actifs pour la pagination (forme objet typée next-intl).
  const baseQuery: Record<string, string> = {};
  for (const k of ["note", "service", "secteur", "q"]) {
    if (sp[k]) baseQuery[k] = sp[k]!;
  }
  const pageHref = (p: number) => ({
    pathname: "/avis" as const,
    query: p > 1 ? { ...baseQuery, page: String(p) } : baseQuery,
  });

  // Section Qualiopi/financement : composants auto-gatés Phase B ; on ne rend la
  // Section entière que si la divulgation OF est activée (évite une section vide).
  // Audit F13 : les composants internes sont gates sur la certification ; sans le
  // meme drapeau ici, la section se rendrait VIDE au lieu de disparaitre.
  const disclosureEnabled = isQualiopiCertificationObtenue();

  const heroMedia = (
    <figure className="shadow-card m-0 overflow-hidden rounded-2xl">
      <Image
        src="/images/axion-ia-resultats-clients-temoignages-cas-concrets-pme-carre.avif"
        alt="Témoignages et cas concrets de clients PME accompagnés par Axion-IA.com en France"
        width={1200}
        height={1200}
        priority
        sizes="(max-width: 1024px) 100vw, 44vw"
        className="h-auto w-full object-cover"
      />
    </figure>
  );

  return (
    <>
      <JsonLd data={collectionJsonLd} />
      {orgAgg ? <JsonLd data={orgAgg} /> : null}
      {itemListJsonLd ? <JsonLd data={itemListJsonLd} /> : null}

      {/* 1. Hero + réponse directe (AEO) */}
      <Section
        eyebrow="Avis clients"
        title="Avis clients"
        titleEm="Axion-IA.com"
        titleAs="h1"
        tone="halo-warm"
        description="Des retours d'expérience réels sur nos interventions IA — audits, formations, implémentations et accompagnements, partout en France."
        media={heroMedia}
      >
        <Breadcrumbs items={[{ href: "/avis", label: "Avis clients" }]} />
        <div className="mt-6 max-w-2xl">
          <AnswerCard
            question="Axion-IA.com a-t-il de bons avis clients ?"
            locale="fr"
            {...(agg ? { sourceLabel: `Moyenne sur ${agg.reviewCount} avis publiés` } : {})}
          >
            {agg
              ? `Axion-IA.com affiche une note moyenne de ${agg.ratingValue.toLocaleString("fr-FR", { minimumFractionDigits: 1 })}/5 sur ${agg.reviewCount} avis clients publiés. Chaque avis est contrôlé manuellement avant publication ; les avis positifs comme négatifs sont publiés.`
              : "Axion-IA.com publie les avis de ses clients après vérification manuelle de leur authenticité. Les avis positifs comme négatifs sont publiés, conformément à la réglementation."}
          </AnswerCard>
        </div>
        <div className="mt-6">
          <Cta href="/avis/deposer" variant="primary">
            <PenLine aria-hidden="true" className="h-4 w-4" />
            Déposer un avis
          </Cta>
        </div>
      </Section>

      {/* 2. Barre de confiance / méthodologie */}
      <Section tone="paper">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: BadgeCheck,
              t: "Avis modérés avant publication",
              d: "Chaque avis est contrôlé manuellement (authenticité, cohérence) avant publication.",
            },
            {
              icon: ShieldCheck,
              t: "Positifs ET négatifs",
              d: "Nous publions tous les avis authentiques. La modération n'écarte que les faux avis ou contenus illégaux.",
            },
            {
              icon: Scale,
              t: "Vos données protégées",
              d: "Seuls le prénom, l'initiale et les données consenties sont affichés. Toutes les règles sont expliquées dans « Comment nous contrôlons les avis ».",
            },
          ].map((x) => (
            <div
              key={x.t}
              className="border-border bg-canvas shadow-subtle flex h-full flex-col gap-3 rounded-2xl border p-6"
            >
              <span className="bg-terracotta/10 text-terracotta inline-flex h-11 w-11 items-center justify-center rounded-xl">
                <x.icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="text-fg font-semibold">{x.t}</p>
              <p className="text-fg-soft text-sm leading-relaxed">{x.d}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center">
          <Link href="/avis/charte" className="text-primary font-medium underline">
            Comment nous contrôlons les avis →
          </Link>
        </p>
      </Section>

      {/* 2b. Scannez pour laisser un avis (cross-device / partage) */}
      <Section tone="canvas">
        <ReviewQrCta context="hub" className="mx-auto max-w-2xl" />
      </Section>

      {/* 3. Synthèse des notes */}
      {agg ? (
        <Section tone="sand">
          <RatingBreakdown agg={agg} />
        </Section>
      ) : null}

      {/* 4. Filtres + 5. Grille */}
      <Section tone="canvas" title="Tous les" titleEm="avis">
        <ReviewFiltersBar
          values={{ note: sp.note, service: sp.service, secteur: sp.secteur, q: sp.q }}
          resetHref="/avis"
        />
        <p className="text-fg-muted mt-4 text-sm" aria-live="polite">
          {reviews.total} avis
        </p>
        {reviews.items.length === 0 ? (
          <div className="border-border mt-6 rounded-2xl border border-dashed p-10 text-center">
            <p className="text-fg-soft">
              Aucun avis ne correspond {reviews.total === 0 ? "encore" : "à ces critères"}.{" "}
              <Link href="/avis/deposer" className="text-primary underline">
                Soyez le premier à laisser un avis
              </Link>
              .
            </p>
          </div>
        ) : (
          <>
            <ul className="mt-6 grid list-none gap-6 p-0 md:grid-cols-2 lg:grid-cols-3">
              {reviews.items.map((r) => (
                <li key={r.id}>
                  <ReviewCard review={r} />
                </li>
              ))}
            </ul>
            {totalPages > 1 ? (
              <nav
                className="mt-8 flex items-center justify-center gap-4"
                aria-label="Pagination des avis"
              >
                {reviews.page > 1 ? (
                  <Link href={pageHref(reviews.page - 1)} className="text-primary underline">
                    ← Précédent
                  </Link>
                ) : null}
                <span className="text-fg-muted text-sm">
                  Page {reviews.page} / {totalPages}
                </span>
                {reviews.page < totalPages ? (
                  <Link href={pageHref(reviews.page + 1)} className="text-primary underline">
                    Suivant →
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </>
        )}
      </Section>

      {/* 7. Avis par service — nos prestations notées */}
      {topServices.length > 0 ? (
        <Section
          tone="paper"
          eyebrow="Par service"
          title="Nos prestations"
          titleEm="notées par nos clients"
          description="Retrouvez les retours d'expérience pour chacune de nos interventions IA."
        >
          <ul className="grid list-none gap-5 p-0 md:grid-cols-2 lg:grid-cols-3">
            {topServices.map((f) => {
              // Icône + couleur d'accent SSOT (cohérent tout le site) ; fallback neutre.
              const serviceId = AVIS_KEY_TO_SERVICE_ID[f.key];
              const visual = serviceId ? SERVICE_VISUAL[serviceId] : null;
              const Icon = visual?.Icon ?? Star;
              const a = visual ? ACCENT_CLASSES[visual.accent] : null;
              return (
                <li key={f.key}>
                  <Link
                    href={{
                      pathname: "/avis/service/[service]",
                      params: { service: slugFacetteOffre(f.key as never) },
                    }}
                    className="border-border bg-canvas shadow-subtle hover:shadow-elevated flex h-full flex-col gap-3 rounded-2xl border p-6 transition hover:-translate-y-0.5"
                  >
                    <span
                      className={cn(
                        "inline-flex h-11 w-11 items-center justify-center rounded-xl",
                        a ? a.chip : "bg-terracotta/10 text-terracotta",
                      )}
                    >
                      <Icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <span className="text-fg text-lg font-semibold tracking-tight">
                      {getOffre(f.key)?.libelle ?? f.key}
                    </span>
                    <span
                      className={cn("mt-auto text-sm font-medium", a ? a.text : "text-terracotta")}
                    >
                      {f.count} avis →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      {/* 8. Couverture géographique — nous intervenons partout en France */}
      {topCities.length > 0 || topDepts.length > 0 ? (
        <Section
          tone="sand"
          eyebrow="Partout en France"
          title="Nous intervenons"
          titleEm="partout en France"
          description="Nos clients nous notent aux quatre coins du pays — en présentiel comme à distance. Filtrez les avis par ville ou par département."
        >
          {topCities.length > 0 ? (
            <>
              <p className="text-fg mb-3 flex items-center gap-2 text-sm font-semibold">
                <MapPin aria-hidden="true" className="text-terracotta h-4 w-4" /> Par ville
              </p>
              <ul className="flex flex-wrap gap-2">
                {topCities.map((f) => (
                  <li key={f.key}>
                    <Link
                      href={{ pathname: "/avis/ville/[ville]", params: { ville: f.key } }}
                      className="text-fg-soft bg-paper border-border hover:border-terracotta hover:text-terracotta inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-medium transition"
                    >
                      {prettifyCity(f.key)} <span className="text-fg-muted ml-1">({f.count})</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {topDepts.length > 0 ? (
            <>
              <p className="text-fg mt-6 mb-3 flex items-center gap-2 text-sm font-semibold">
                <MapPin aria-hidden="true" className="text-terracotta h-4 w-4" /> Par département
              </p>
              <ul className="flex flex-wrap gap-2">
                {topDepts.map((f) => (
                  <li key={f.key}>
                    <Link
                      href={{ pathname: "/avis/departement/[code]", params: { code: f.key } }}
                      className="text-fg-soft bg-paper border-border hover:border-terracotta hover:text-terracotta inline-flex items-center rounded-full border px-3 py-1.5 text-[13px] font-medium transition"
                    >
                      Dép. {f.key} <span className="text-fg-muted ml-1">({f.count})</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Section>
      ) : null}

      {/* 9. Secteurs d'activité — cartes-photos (assets partagés avec /secteurs) */}
      {topSectors.length > 0 ? (
        <Section
          tone="paper"
          eyebrow="Par secteur"
          title="Tous les"
          titleEm="secteurs d'activité"
          description="De l'industrie au juridique, nos clients viennent de tous les horizons. Explorez les avis par secteur d'activité."
        >
          <ul className="grid list-none gap-5 p-0 md:grid-cols-2 lg:grid-cols-3">
            {topSectors.map((f) => {
              const sector = getClientSector(f.key);
              return (
                <li key={f.key}>
                  <Link
                    href={{ pathname: "/avis/secteur/[secteur]", params: { secteur: f.key } }}
                    className="border-border hover:border-border-strong hover:shadow-card group flex h-full flex-col overflow-hidden rounded-2xl border transition"
                  >
                    <div className="relative aspect-[16/9] overflow-hidden">
                      <Image
                        src={`/illustrations/secteurs/${f.key}.avif`}
                        alt={`Avis clients ${clientSectorLabel(f.key)} — Axion-IA.com`}
                        width={1600}
                        height={1000}
                        loading="lazy"
                        decoding="async"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                      {sector?.emoji ? (
                        <span
                          aria-hidden="true"
                          className="bg-bg/85 ring-border-strong/30 absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-lg text-lg ring-1 backdrop-blur"
                        >
                          {sector.emoji}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col gap-1 p-5">
                      <span className="text-fg text-lg font-semibold tracking-tight">
                        {clientSectorLabel(f.key)}
                      </span>
                      <span className="text-terracotta mt-auto text-sm font-medium">
                        {f.count} avis →
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      {/* 9b. Organisme de formation certifié & finançable (auto-gaté Phase B) */}
      {disclosureEnabled ? (
        <Section
          tone="canvas"
          eyebrow="Organisme de formation"
          title="Une expertise IA"
          titleEm="finançable"
          description="Axion-IA.com est un organisme de formation engagé dans une démarche qualité. Selon votre situation, nos formations peuvent faire l'objet d'une prise en charge."
        >
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <QualiopiBadge variant="card" />
            <FinancingBadges seed="avis-hub" />
          </div>
        </Section>
      ) : null}

      {/* 10. FAQ (AEO — FAQPage JSON-LD + speakable via FaqBlock) */}
      <FaqBlock
        tone="canvas"
        eyebrow="FAQ"
        title="Vos questions sur les"
        titleEm="avis clients"
        description="Vérification, modération, note globale, dépôt — l'essentiel sur les avis clients Axion-IA.com."
        items={FAQ_ITEMS}
      />

      {/* 12. CTA final */}
      <CtaBlock
        title="Vous êtes client ?"
        titleEm="Partagez votre avis"
        description="Votre retour aide d'autres dirigeants à se décider — et nous aide à progresser."
        tone="mocha"
        cta={
          <Cta href="/avis/deposer" variant="primary">
            Déposer un avis
          </Cta>
        }
      />
    </>
  );
}
