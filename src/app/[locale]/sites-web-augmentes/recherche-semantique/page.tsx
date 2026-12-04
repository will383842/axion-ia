import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { routing, type Locale } from "@/i18n/routing";
import { SitesWebLandingPage } from "@/components/services/sites-web/SitesWebLandingPage";
import { getSitesWeb } from "@/content/sites-web";
import { buildProductMetadata } from "@/lib/seo";
import { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import { termesPourOffre } from "@/content/maillage-glossaire";

const SLUG = "recherche-semantique" as const;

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
      ? "Recherche sémantique IA pour votre site · Axion-IA"
      : "AI semantic search for your site · Axion-IA",
    description: isFr
      ? "Remplacez la recherche mot-clé de votre site par une recherche sémantique IA : elle comprend l'intention, trouve le bon contenu, convertit mieux."
      : "Replace your site's keyword search with AI semantic search: it understands intent, finds the right content, converts better. Fixed fee.",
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
      {/* Infographies reçues pour cette page — sous la page, avant le glossaire lié. */}
      <InfographiesDeLaPage chemin="/fr/sites-web-augmentes/recherche-semantique" locale={locale} />
      <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
    </>
  );
}
