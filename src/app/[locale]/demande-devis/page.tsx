// Page publique parcours B (Sprint X.5bis — Booking V1).
//
// /fr/demande-devis (FR) + /en/request-quote (EN) — formulaire qualifié pour
// l'IA Custom / packs annuels. Pas de slot calendrier.
//
// Cf. 04-PLAN-EXECUTION Sprint X.5bis + UX-E2E-VERIFICATION.

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { HeroBadge } from "@/components/marketing/HeroBadge";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { JsonLd } from "@/components/marketing/JsonLd";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ intervention?: string }>;
}

const COPY = {
  fr: {
    title: "Demande de devis qualifiée",
    titleEm: "pour projets sur-mesure",
    description:
      "Pour l'IA Custom, les packs annuels ou les transformations multi-services : remplissez ce formulaire qualifié. Williams vous recontactera pour échanger sur votre besoin.",
    breadcrumb: "Demande de devis",
  },
  en: {
    title: "Qualified quote request",
    titleEm: "for custom projects",
    description:
      "For custom AI, annual packs, or multi-department transformations: fill in this qualified form. Williams will get back to you to discuss your need.",
    breadcrumb: "Quote request",
  },
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : version nouvelle seulement si la clé vaut « nouvelle », ou en aperçu admin (noindex).
  if (await pageNouvelle("demande-devis", locale)) {
    const { metaDemandeDevis2027 } = await import("./_v2027/meta-2027");
    return avecApercu("demande-devis", await metaDemandeDevis2027());
  }
  const isFr = locale === "fr";
  const path = isFr ? "/demande-devis" : "/request-quote";
  return buildProductMetadata({
    locale,
    path,
    title: isFr
      ? "Demande de devis · projets IA sur-mesure · Axion-IA.com"
      : "AI project quote request · Axion-IA.com",
    description: isFr
      ? "Formulaire de demande de devis pour l'IA Custom, les packs annuels et les transformations multi-services. Décrivez votre projet, Axion-IA.com vous répond."
      : "Form for custom AI, annual packs and multi-department transformations.",
    alternates: { fr: "/demande-devis", en: "/request-quote" },
  });
}

export default async function DemandeDevisPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const isFr = locale === "fr";
  const t = COPY[locale === "fr" ? "fr" : "en"];
  const sp = await searchParams;
  const defaultIntervention = sp.intervention?.trim() || undefined;
  // Refonte 2027 : nouveau corps (serveur seulement) si la clé vaut « nouvelle » ou en aperçu admin. L'ancien code suit, inchangé.
  if (await pageNouvelle("demande-devis", locale)) {
    const { CorpsDemandeDevis2027 } = await import("./_v2027/Corps");
    return <CorpsDemandeDevis2027 defaultIntervention={defaultIntervention} />;
  }

  const breadcrumbItems = [{ href: "/demande-devis", label: t.breadcrumb }];

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      <section className="bg-halo-warm relative overflow-hidden py-12 sm:py-16 lg:py-20">
        <Container className="relative">
          {/* Eyebrow → pastille centrée sur la page, au-dessus du contenu. */}
          <HeroBadge className="mb-8 sm:mb-10">
            <span
              aria-hidden="true"
              className="bg-terracotta inline-block h-1.5 w-1.5 rounded-full"
            />
            {isFr ? "Parcours sur-mesure" : "Custom path"}
          </HeroBadge>
          <div className="max-w-3xl">
            <h1 className="display-editorial text-fg">
              {t.title}{" "}
              <span
                className="text-terracotta-deep mx-2 italic"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {t.titleEm}
              </span>
            </h1>
            <p className="text-fg-soft mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl">
              {t.description}
            </p>
          </div>
        </Container>
      </section>

      <section className="py-12 sm:py-16">
        <Container className="max-w-2xl">
          <UnifiedContactForm
            defaultType="devis"
            advancedOpenByDefault
            source="/demande-devis"
            {...(defaultIntervention ? { defaultSubType: defaultIntervention } : {})}
          />
        </Container>
      </section>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "OrderAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/${locale}/demande-devis`,
            actionPlatform: [
              "http://schema.org/DesktopWebPlatform",
              "http://schema.org/MobileWebPlatform",
            ],
          },
          result: {
            "@type": "Order",
            orderStatus: "http://schema.org/OrderProcessing",
            name: isFr
              ? "Demande de devis personnalisé · Axion-IA.com"
              : "Custom quote request · Axion-IA.com",
          },
        }}
        scriptId="jsonld-order-action"
      />
    </>
  );
}
