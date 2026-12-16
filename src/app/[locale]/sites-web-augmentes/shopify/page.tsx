import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { SitesWebLandingPage } from "@/components/services/sites-web/SitesWebLandingPage";
import { getSitesWeb } from "@/content/sites-web";
import { buildProductMetadata } from "@/lib/seo";
import { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import { termesPourOffre } from "@/content/maillage-glossaire";

const SLUG = "shopify" as const;

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const c = getSitesWeb(SLUG);
  const isFr = locale === "fr";
  return buildProductMetadata({
    locale,
    path: isFr ? c.pathFr : c.pathEn,
    title: isFr
      ? "IA pour Shopify : un assistant d’achat · Axion-IA.com"
      : "AI for Shopify: shopping assistant & reco · Axion-IA.com",
    description: isFr
      ? "Un assistant d’achat IA sur votre boutique Shopify. Il répond aux questions sur vos produits et oriente vers le bon article, sans toucher à votre thème."
      : "We graft onto your Shopify an AI shopping assistant grounded in your product sheets + relevant recommendations, no rebuild. Less support, higher cart.",
    alternates: { fr: c.pathFr, en: c.pathEn },
  });
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <>
      <SitesWebLandingPage slug={SLUG} locale={locale as Locale} />
      <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
    </>
  );
}
