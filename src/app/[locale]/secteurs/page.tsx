import { SELECTEURS_SPEAKABLE_ANCIENNES_PAGES } from "@/lib/seo/speakable-universal";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";

import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { StickyMobileCta } from "@/components/marketing/StickyMobileCta";
import { CLIENT_SECTORS } from "@/content/sectors";
import { getRepresentativePageImage } from "@/lib/seo/page-images";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import {
  buildProductMetadata,
  buildItemListJsonLd,
  buildCollectionPageJsonLd,
  buildPageImageGraphJsonLd,
  buildPrimaryImageOfPage,
  SITE_URL,
} from "@/lib/seo";

// ============================================================================
// Hub /secteurs — Phase 3 SEO secteurs (2026-06-21). Pilier listant les 10
// secteurs client (santé, BTP, juridique…). Chaque carte mène au pilier
// /secteurs/[secteur], qui déroule les 5 activités Axion-IA.com contextualisées
// par la pain-matrix sectorielle (contenu unique par combo → anti-doorway HCU :
// pas de page « gabarit ville-swap », mais du contenu métier réellement différencié).
// ============================================================================

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

/** L'aperçu ne doit jamais casser la page publique : s'il ne peut pas être lu, on sert l'ancienne page. */
async function nouvelle2027(locale: string): Promise<boolean> {
  try {
    return await pageNouvelle("secteurs", locale);
  } catch {
    return false;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : version nouvelle seulement si la clé vaut « nouvelle », ou en aperçu admin (noindex).
  if (await nouvelle2027(locale)) {
    const { metaHub } = await import("./_v2027/meta-2027");
    return avecApercu("secteurs", await metaHub());
  }
  const isFr = locale === "fr";
  const title = isFr
    ? "L’IA par secteur : ce qu’elle change · Axion-IA.com"
    : "AI by business sector · industry use cases · Axion-IA.com";
  return {
    ...(await buildProductMetadata({
      locale,
      path: "/secteurs",
      title,
      description: isFr
        ? "Comptabilité, BTP, santé, commerce, RH… Pour chaque métier, ce que l’IA change dans la journée. Choisissez votre secteur et voyez par où commencer."
        : "AI applied to your sector: accounting, construction, healthcare, legal, retail, industry, HR, public sector… Concrete use cases, quantified benefits and a roadmap per industry.",
    })),
    title: { absolute: title },
  };
}

export default async function SecteursHub({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement, contenu-2027, aucune lecture en base). L'ancien code suit, inchangé.
  if (await nouvelle2027(locale)) {
    const { CorpsHub2027 } = await import("./_v2027/CorpsHub");
    return <CorpsHub2027 />;
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  const breadcrumbItems = [{ href: "/secteurs", label: isFr ? "Secteurs" : "Sectors" }];

  // Image représentative (héro) : rendue à droite du h1 ET propagée au JSON-LD
  // ImageObject + sitemap images via le SSOT `page-images.ts` (même URL crawlable).
  const heroImage = getRepresentativePageImage("/secteurs");
  const secteursImagesJsonLd = buildPageImageGraphJsonLd({ locale: loc, path: "/secteurs" });
  const primaryImageOfPage = buildPrimaryImageOfPage("/secteurs");

  const heroMedia = heroImage ? (
    <figure className="shadow-card m-0 overflow-hidden rounded-2xl">
      <Image
        src={heroImage.src}
        alt={isFr ? heroImage.altFr : heroImage.altEn}
        width={heroImage.width}
        height={heroImage.height}
        priority
        sizes="(max-width: 1024px) 100vw, 40vw"
        className="h-auto w-full object-cover"
      />
    </figure>
  ) : undefined;

  // Nœud CollectionPage page-level — porteur du `speakable` (h1). Réutilise
  // EXACTEMENT le titre/description de la metadata (pas de réécriture).
  const collectionPageJsonLd = buildCollectionPageJsonLd({
    locale: loc,
    path: "/secteurs",
    name: isFr
      ? "L’IA par secteur : ce qu’elle change · Axion-IA.com"
      : "AI by business sector · industry use cases · Axion-IA.com",
    description: isFr
      ? "Comptabilité, BTP, santé, commerce, RH… Pour chaque métier, ce que l’IA change dans la journée. Choisissez votre secteur et voyez par où commencer."
      : "AI applied to your sector: accounting, construction, healthcare, legal, retail, industry, HR, public sector… Concrete use cases, quantified benefits and a roadmap per industry.",
    speakable: { selectors: SELECTEURS_SPEAKABLE_ANCIENNES_PAGES },
    ...(primaryImageOfPage ? { extra: { primaryImageOfPage } } : {}),
  });

  const itemListJsonLd = buildItemListJsonLd({
    locale: loc,
    path: "/secteurs",
    name: isFr
      ? "Secteurs d'activité couverts par Axion-IA.com"
      : "Business sectors covered by Axion-IA.com",
    items: CLIENT_SECTORS.map((s, idx) => ({
      position: idx + 1,
      name: s.labelFr,
      url: `${SITE_URL}/${loc}/secteurs/${s.slug}`,
      description: isFr ? `Solutions IA pour ${s.fullFr}.` : `AI solutions for ${s.fullFr}.`,
    })),
  });

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      <Section
        tone="halo-warm"
        titleAs="h1"
        eyebrow={isFr ? "Secteurs d'activité" : "Business sectors"}
        title={
          isFr
            ? "L’IA par secteur d’activité : ce qu’elle change dans votre métier"
            : "Practical AI, in the language of your trade."
        }
        description={
          isFr
            ? "Chaque métier a ses contraintes, son vocabulaire et ses tâches qui prennent du temps. Cette page rassemble nos secteurs, de l’artisanat aux collectivités, en passant par le BTP, la santé, le commerce et l’industrie. Choisissez le vôtre pour voir ce que l’IA y change, avec vos mots, et par où commencer."
            : "Every sector has its constraints, vocabulary and time sinks. We start from your real use cases — not a generic pitch — to show where AI saves time and money."
        }
        media={heroMedia}
      >
        <ul className="xs:grid-cols-2 grid grid-cols-1 gap-5 md:grid-cols-3" role="list">
          {CLIENT_SECTORS.map((s) => (
            <li key={s.slug}>
              <Link
                href={`/${loc}/secteurs/${s.slug}`}
                className="border-border hover:border-border-strong hover:shadow-card group flex h-full flex-col overflow-hidden rounded-2xl border transition"
              >
                <div className="relative aspect-[16/9] overflow-hidden">
                  <Image
                    src={`/illustrations/secteurs/${s.slug}.avif`}
                    alt={
                      isFr
                        ? `${s.labelFr} et intelligence artificielle — Axion-IA.com accompagne ${s.fullFr}.`
                        : `${s.labelFr} and artificial intelligence — Axion-IA.com supports ${s.fullFr}.`
                    }
                    width={1600}
                    height={1000}
                    loading="lazy"
                    decoding="async"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  <span
                    aria-hidden="true"
                    className="bg-bg/85 ring-border-strong/30 absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-lg text-lg ring-1 backdrop-blur"
                  >
                    {s.emoji}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <span className="text-fg text-lg font-semibold">{s.labelFr}</span>
                  <span className="text-fg-soft text-sm leading-relaxed">
                    {isFr ? `Solutions IA pour ${s.fullFr}.` : `AI solutions for ${s.fullFr}.`}
                  </span>
                  <span className="text-terracotta mt-auto pt-2 text-sm font-semibold">
                    {isFr ? "Voir les cas d'usage →" : "See use cases →"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>

        <p className="text-fg-muted mt-8 text-xs">
          {isFr ? "Photos d'illustration : " : "Illustration photos: "}
          <a
            href="https://unsplash.com/?utm_source=axion-ia&utm_medium=referral"
            target="_blank"
            rel="nofollow noopener"
            className="hover:text-fg underline-offset-2 hover:underline"
          >
            Unsplash
          </a>
          {isFr
            ? " — crédits photographes détaillés sur chaque page secteur."
            : " — detailed photographer credits on each sector page."}
        </p>
      </Section>

      <StickyMobileCta
        href="/appel"
        label={isFr ? "Réserver un appel" : "Book a call"}
        track="secteurs-hub-sticky-call"
        threshold={500}
      />

      {/* Bloc « Infographies » : dernier bloc éditorial (page mince), sous la ligne de flottaison. */}
      <InfographiesDeLaPage chemin="/fr/secteurs" locale={loc} />

      <JsonLd data={collectionPageJsonLd} />
      {secteursImagesJsonLd ? <JsonLd data={secteursImagesJsonLd} /> : null}
      <JsonLd data={itemListJsonLd} scriptId="jsonld-secteurs-itemlist" />
    </>
  );
}
