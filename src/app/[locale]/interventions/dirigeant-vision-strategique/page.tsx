import type { Metadata } from "next";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { InterventionDetailPage } from "@/components/sections/InterventionDetailPage";
import { INTERVENTION_DETAIL_CONFIGS } from "@/content/intervention-detail-configs";
import { buildProductMetadata } from "@/lib/seo";
import { metadataCanoniqueVersCoaching } from "@/lib/seo/coaching-canonical";

// Sprint 14.10.7 (Will 2026-05-12) — wrapper page détail Vision IA stratégique.

const SLUG = "dirigeant-vision-strategique" as const;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("interventions", locale)) {
    return avecApercu("interventions", await (await import("./_v2027/meta-2027")).metaVision2027());
  }
  const c = INTERVENTION_DETAIL_CONFIGS[SLUG];
  const isFr = locale === "fr";
  const meta = await buildProductMetadata({
    locale,
    path: isFr
      ? "/interventions/dirigeant-vision-strategique"
      : "/interventions/executive-strategic-vision",
    title: isFr
      ? "Vision IA stratégique · 1 jour 1-to-1 · Axion-IA.com"
      : "Strategic AI vision · 1 day 1-on-1 · Axion-IA.com",
    description: isFr ? c.promiseFr : c.promiseEn,
    alternates: {
      fr: "/interventions/dirigeant-vision-strategique",
      en: "/interventions/executive-strategic-vision",
    },
  });
  // V2-08 : le coaching dirigeant se lit sur la page de référence `/un-a-un`.
  return metadataCanoniqueVersCoaching(meta, locale);
}

export default async function DirigeantVisionStrategiquePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("interventions", locale)) {
    const { CorpsVision2027 } = await import("./_v2027/Corps");
    return <CorpsVision2027 />;
  }
  return <InterventionDetailPage slug={SLUG} locale={locale as Locale} />;
}
