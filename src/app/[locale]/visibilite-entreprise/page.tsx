// Landing « Votre entreprise présentée sur Axion-IA.com » (refonte données, lot 4).
//
// Seule promesse tenue : « Votre entreprise présentée sur Axion-IA.com, avec un lien
// vers votre site », sur accord écrit (CGV 37.1). Ni « offert », ni backlink, ni SEO,
// ni page dédiée, ni podcast, ni relais : rien de cela n'est construit ni décidé.
// Server Component pur (Web Vitals) ; seul StickyMobileCta porte du JS.

import { SELECTEURS_SPEAKABLE_ANCIENNES_PAGES } from "@/lib/seo/speakable-universal";
import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ArrowRight, Link2, ShieldCheck, Sparkles } from "lucide-react";
import { routing, type Locale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Container } from "@/components/layout/Container";
import { Section } from "@/components/layout/Section";
import { Cta } from "@/components/marketing/Cta";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { ClientLogosMarqueeBand } from "@/components/services/audit/ClientLogosMarqueeBand";
import { FaqAccordion } from "@/components/marketing/FaqAccordion";
import { StickyMobileCta } from "@/components/marketing/StickyMobileCta";
import { VisibiliteBenefits } from "@/components/visibilite/VisibiliteBenefits";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { VISIBILITE_UNSPLASH } from "@/content/visibilite-entreprise-unsplash";
import { CLIENT_SECTORS } from "@/content/sectors";
import { getVillesCitablesMaillage } from "@/content/villes/core";
import {
  buildProductMetadata,
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
  buildPageImageGraphJsonLd,
  buildPrimaryImageOfPage,
  SITE_URL,
} from "@/lib/seo";
import { getPageImages } from "@/lib/seo/page-images";

interface Props {
  params: Promise<{ locale: string }>;
}

const PATH = "/visibilite-entreprise";

export const revalidate = 3600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : version nouvelle seulement si la clé vaut « nouvelle », ou en aperçu admin (noindex).
  if (await pageNouvelle("visibilite-entreprise", locale)) {
    const { metaVisibilite2027 } = await import("./_v2027/meta-2027");
    return avecApercu("visibilite-entreprise", await metaVisibilite2027());
  }
  const isFr = locale === "fr";
  const title = isFr
    ? "Votre entreprise présentée sur Axion-IA.com · Axion-IA.com"
    : "Your company featured on Axion-IA.com | Axion-IA.com";
  const description = isFr
    ? "Avec la Journée IA, votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site. Sur accord écrit de votre part."
    : "With the AI Day, your company is featured on Axion-IA.com, with a link to your website, by written agreement.";
  return {
    ...(await buildProductMetadata({ locale, path: PATH, title, description })),
    title: { absolute: title },
  };
}

export default async function VisibiliteClient({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement) si la clé vaut « nouvelle » ou en aperçu admin. L'ancien code suit, inchangé.
  if (await pageNouvelle("visibilite-entreprise", locale)) {
    const { CorpsVisibilite2027 } = await import("./_v2027/Corps");
    return <CorpsVisibilite2027 />;
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  const pageImages = getPageImages(PATH);
  const heroImage = pageImages.find((i) => i.slot === "hero");
  const villes = getVillesCitablesMaillage().slice(0, 60);
  const bannerImage = pageImages.find((i) => i.slot === "banner");
  const processImage = VISIBILITE_UNSPLASH.find((i) => i.slot === "hero");

  const breadcrumbItems = [
    { href: PATH, label: isFr ? "Visibilité entreprise" : "Company visibility" },
  ];

  // ── JSON-LD ────────────────────────────────────────────────────────────────
  const primaryImage = buildPrimaryImageOfPage(PATH);
  const collectionPageJsonLd = buildCollectionPageJsonLd({
    locale: loc,
    path: PATH,
    name: isFr
      ? "Votre entreprise présentée sur Axion-IA.com"
      : "Your company featured on Axion-IA.com",
    description: isFr
      ? "Votre entreprise présentée sur Axion-IA.com, avec un lien vers votre site, sur accord écrit."
      : "Your company featured on Axion-IA.com, with a link to your website, by written agreement.",
    speakable: { selectors: SELECTEURS_SPEAKABLE_ANCIENNES_PAGES },
    ...(primaryImage ? { extra: { primaryImageOfPage: primaryImage } } : {}),
  });

  const benefitList = isFr
    ? [
        {
          name: "Votre entreprise présentée sur Axion-IA.com",
          desc: "Une présentation de votre entreprise, avec un lien vers votre site.",
        },
      ]
    : [
        {
          name: "Your company featured on Axion-IA.com",
          desc: "A presentation of your company, with a link to your website.",
        },
      ];

  const itemListJsonLd = buildItemListJsonLd({
    locale: loc,
    path: PATH,
    name: isFr
      ? "Ce que comprend la présentation de votre entreprise"
      : "What the presentation of your company includes",
    items: benefitList.map((b, i) => ({
      position: i + 1,
      name: b.name,
      url: `${SITE_URL}/${loc}${PATH}#levier-${i + 1}`,
      description: b.desc,
    })),
  });

  const imageGraphJsonLd = buildPageImageGraphJsonLd({ locale: loc, path: PATH });

  // ── Contenu ────────────────────────────────────────────────────────────────
  const heroChips: ReadonlyArray<{ icon: typeof Sparkles; label: string }> = [
    { icon: Sparkles, label: isFr ? "Votre entreprise présentée" : "Your company featured" },
    { icon: Link2, label: isFr ? "Un lien vers votre site" : "A link to your website" },
    { icon: ShieldCheck, label: isFr ? "Sur accord écrit" : "By written agreement" },
  ];

  const valeurs: ReadonlyArray<{ icon: typeof Sparkles; title: string; body: string }> = [
    {
      icon: Sparkles,
      title: isFr ? "Votre entreprise présentée" : "Your company featured",
      body: isFr
        ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site."
        : "Your company is featured on Axion-IA.com, with a link to your website.",
    },
    {
      icon: ShieldCheck,
      title: isFr ? "Sur accord écrit" : "By written agreement",
      body: isFr
        ? "Rien n'est publié sans votre accord écrit."
        : "Nothing is published without your written agreement.",
    },
  ];

  const steps: ReadonlyArray<{ n: string; title: string; body: string }> = [
    {
      n: "01",
      title: isFr ? "Vous faites la Journée IA" : "You book the AI Day",
      body: isFr
        ? "La présentation de votre entreprise fait partie des avantages de la Journée IA."
        : "The presentation of your company is one of the AI Day benefits.",
    },
    {
      n: "02",
      title: isFr ? "Vous donnez votre accord écrit" : "You give your written agreement",
      body: isFr
        ? "Vous donnez votre accord par écrit (CGV, article 37.1)."
        : "You give your agreement in writing (T&Cs, article 37.1).",
    },
    {
      n: "03",
      title: isFr ? "On publie" : "We publish",
      body: isFr
        ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site."
        : "Your company is featured on Axion-IA.com, with a link to your website.",
    },
  ];

  const faqItems: ReadonlyArray<{ id: string; question: string; answer: string }> = [
    {
      id: "definition",
      question: isFr
        ? "En quoi consiste la présentation de mon entreprise ?"
        : "What does the presentation of my company involve?",
      answer: isFr
        ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site."
        : "Your company is featured on Axion-IA.com, with a link to your website.",
    },
    {
      id: "accord",
      question: isFr
        ? "Faut-il mon accord pour être présenté ?"
        : "Do you need my agreement to feature my company?",
      answer: isFr
        ? "Oui. Rien n'est publié sans votre accord écrit (CGV, article 37.1)."
        : "Yes. Nothing is published without your written agreement (T&Cs, article 37.1).",
    },
  ];

  const heroCtas = (
    <>
      <Cta href="/appel" variant="primary" size="lg" track="visibilite-hero-appel">
        {isFr ? "Réserver un appel" : "Book a call"}
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </Cta>
      <Cta href="/contact" variant="outline" size="lg" track="visibilite-hero-contact">
        {isFr ? "Écrire un message" : "Send a message"}
      </Cta>
    </>
  );

  return (
    <>
      <JsonLd data={collectionPageJsonLd} />
      <JsonLd data={itemListJsonLd} />
      {imageGraphJsonLd ? <JsonLd data={imageGraphJsonLd} /> : null}

      <div className="bg-halo-warm">
        <Container className="pt-6">
          <Breadcrumbs items={breadcrumbItems} />
        </Container>
      </div>

      {/* ── HÉRO ─────────────────────────────────────────────────────────── */}
      <Section
        titleAs="h1"
        eyebrow={isFr ? "La Journée IA" : "The AI Day"}
        title={isFr ? "Votre entreprise présentée" : "Your company featured"}
        titleEm={isFr ? "sur Axion-IA.com" : "on Axion-IA.com"}
        description={
          isFr
            ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site. Sur accord écrit de votre part."
            : "Your company is featured on Axion-IA.com, with a link to your website, by written agreement."
        }
        media={
          heroImage ? (
            <Image
              src={heroImage.src}
              alt={isFr ? heroImage.altFr : heroImage.altEn}
              width={heroImage.width}
              height={heroImage.height}
              priority
              sizes="(max-width: 1024px) 100vw, 48vw"
              className="mx-auto h-auto w-full max-w-[520px] rounded-2xl"
            />
          ) : undefined
        }
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-3">{heroCtas}</div>
          <ul role="list" className="flex flex-wrap gap-2">
            {heroChips.map((c) => (
              <li
                key={c.label}
                className="text-fg bg-paper/70 border-border inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium"
              >
                <c.icon aria-hidden="true" className="text-terracotta h-3.5 w-3.5" />
                {c.label}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* ── PREUVE SOCIALE (logos défilants) ─────────────────────────────── */}
      <ClientLogosMarqueeBand isFr={isFr} />

      {/* ── CE QUE COMPREND LA PRÉSENTATION ──────────────────────────────── */}
      <Section
        id="leviers"
        eyebrow={isFr ? "Votre entreprise, présentée" : "Your company, featured"}
        title={isFr ? "Une présentation," : "A presentation,"}
        titleEm={isFr ? "avec un lien vers votre site" : "with a link to your website"}
        description={
          isFr
            ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site."
            : "Your company is featured on Axion-IA.com, with a link to your website."
        }
      >
        <VisibiliteBenefits isFr={isFr} />
      </Section>

      {/* ── BANDEAU ÉQUIPE (respiration visuelle) ────────────────────────── */}
      {bannerImage ? (
        <div className="bg-bg">
          <Container>
            <Image
              src={bannerImage.src}
              alt={isFr ? bannerImage.altFr : bannerImage.altEn}
              width={bannerImage.width}
              height={bannerImage.height}
              sizes="(max-width: 1366px) 100vw, 1366px"
              className="aspect-[21/9] h-auto w-full rounded-3xl object-cover md:aspect-[3/1]"
            />
          </Container>
        </div>
      ) : null}

      {/* ── LA VALEUR ────────────────────────────────────────────────────── */}
      <Section id="valeur" tone="paper">
        <header className="mb-10 max-w-3xl">
          <h2 className="text-fg text-[clamp(2rem,7vw,2.75rem)] leading-[1.05] font-semibold tracking-tight">
            {isFr ? "Ce que vous obtenez" : "What you get"}
          </h2>
        </header>
        <ul role="list" className="flex flex-col gap-6">
          {valeurs.map((v) => (
            <li key={v.title} className="flex gap-4">
              <span className="bg-terracotta-soft text-terracotta-deep inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                <v.icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-fg text-base font-semibold tracking-tight">{v.title}</h3>
                <p data-speakable className="text-fg-soft mt-1 text-sm leading-relaxed">
                  {v.body}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* ── COMMENT ÇA SE PASSE ──────────────────────────────────────────── */}
      <Section
        tone="paper"
        eyebrow={isFr ? "En trois temps" : "In three steps"}
        title={isFr ? "Comment ça" : "How it"}
        titleEm={isFr ? "se passe" : "works"}
      >
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:gap-14">
          <ol className="flex flex-col gap-6">
            {steps.map((step) => (
              <li key={step.n} className="flex gap-4">
                <span className="bg-terracotta-soft text-terracotta-deep inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold">
                  {step.n}
                </span>
                <div className="min-w-0 pt-1.5">
                  <h3 className="text-fg text-base font-semibold tracking-tight">{step.title}</h3>
                  <p className="text-fg-soft mt-1 text-sm leading-relaxed">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          {processImage ? (
            <div>
              <Image
                src={processImage.src}
                alt={
                  isFr
                    ? "Équipe d'entreprise présentée sur Axion-IA.com"
                    : "Client company team featured on Axion-IA.com"
                }
                width={processImage.width}
                height={processImage.height}
                loading="lazy"
                sizes="(min-width: 1024px) 38vw, 100vw"
                className="aspect-[4/5] h-auto w-full rounded-3xl object-cover"
              />
              <UnsplashCredit
                photographerName={processImage.photographer}
                photographerUrl={processImage.photographerUrl}
                className="mt-1.5 px-1"
              />
            </div>
          ) : null}
        </div>
        <div className="mt-10 flex flex-wrap gap-3">{heroCtas}</div>
      </Section>

      {/* ── SECTEURS ─────────────────────────────────────────────────────── */}
      <Section
        id="secteurs"
        eyebrow={isFr ? "Tous secteurs" : "Every sector"}
        title={isFr ? "Des secteurs pour" : "Sectors for"}
        titleEm={isFr ? "tous les métiers" : "every trade"}
        description={
          isFr
            ? "Retrouvez les secteurs d'activité que nous accompagnons."
            : "Browse the business sectors we work with."
        }
      >
        <ul
          role="list"
          className="xs:grid-cols-2 grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5"
        >
          {CLIENT_SECTORS.map((s) => (
            <li key={s.slug}>
              <Link
                href={`/secteurs/${s.slug}` as never}
                className="shadow-subtle hover:shadow-elevated group bg-paper flex h-full flex-col overflow-hidden rounded-2xl transition hover:-translate-y-0.5"
              >
                <div className="relative aspect-[16/10] overflow-hidden">
                  <Image
                    src={`/illustrations/secteurs/${s.slug}.avif`}
                    alt={
                      isFr
                        ? `Secteur ${s.fullFr} — Axion-IA.com`
                        : `Sector ${s.fullFr} — Axion-IA.com`
                    }
                    fill
                    sizes="(min-width: 1024px) 20vw, (min-width: 768px) 33vw, (min-width: 479px) 50vw, 100vw"
                    loading="lazy"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span
                    aria-hidden="true"
                    className="bg-paper/90 shadow-subtle absolute top-2.5 left-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-base"
                  >
                    {s.emoji}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <span className="text-fg text-sm font-semibold tracking-tight">{s.labelFr}</span>
                  <span className="text-terracotta mt-auto text-[13px] font-medium">
                    {isFr ? "Voir →" : "See →"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* ── VILLES (GEO / maillage) ──────────────────────────────────────── */}
      <Section
        id="villes"
        tone="paper"
        eyebrow={isFr ? "Partout en France" : "Across France"}
        title={isFr ? "Partout en France," : "Across France,"}
        titleEm={isFr ? "près de chez vous" : "near you"}
        description={isFr ? "Retrouvez nos pages par ville :" : "Browse our pages by city:"}
      >
        <ul role="list" className="flex flex-wrap gap-x-2 gap-y-2.5">
          {villes.map((v) => (
            <li key={v.slug}>
              <Link
                href={`/formations/par-ville/${v.slug}` as never}
                className="text-fg-soft bg-bg border-border hover:border-terracotta hover:text-terracotta inline-flex items-center rounded-full border px-3 py-1.5 text-[13px] font-medium transition"
              >
                {v.nameFr}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <Section
        id="faq"
        eyebrow={isFr ? "Questions fréquentes" : "Frequently asked"}
        title={isFr ? "Vos questions sur la" : "Your questions about the"}
        titleEm={isFr ? "présentation de votre entreprise" : "presentation of your company"}
      >
        <div className="max-w-3xl">
          <FaqAccordion items={faqItems} />
        </div>
      </Section>

      {/* ── CTA FINAL ────────────────────────────────────────────────────── */}
      <CtaBlock
        tone="mocha"
        eyebrow={isFr ? "Un échange" : "A conversation"}
        title={isFr ? "Parlons-en," : "Let's talk,"}
        titleEm={isFr ? "sans engagement" : "no strings attached"}
        description={
          isFr
            ? "Un échange, en visio ou par téléphone, gratuit et sans engagement."
            : "A conversation, by video or phone, free and with no commitment."
        }
        cta={
          <>
            <Cta href="/appel" variant="primary" size="xl" track="visibilite-final-appel">
              {isFr ? "Réserver un appel" : "Book a call"}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Cta>
            <Cta href="/contact" variant="outline" size="xl" track="visibilite-final-contact">
              {isFr ? "Écrire un message" : "Send a message"}
            </Cta>
          </>
        }
      />

      <StickyMobileCta
        href="/appel"
        label={isFr ? "Réserver un appel" : "Book a call"}
        track="visibilite-sticky"
      />
    </>
  );
}
