import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { routing, type Locale } from "@/i18n/routing";
import { SitesWebLandingPage } from "@/components/services/sites-web/SitesWebLandingPage";
import { getSitesWeb } from "@/content/sites-web";
import { buildProductMetadata } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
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
  const meta = await buildProductMetadata({
    locale,
    path: isFr ? c.pathFr : c.pathEn,
    title: isFr
      ? "Recherche intelligente pour site e-commerce · Axion-IA.com"
      : "AI semantic search for your site · Axion-IA.com",
    description: isFr
      ? "Un client tape « robe pour un mariage en été » : votre site comprend et propose les bons produits. Recherche intelligente pour votre site e-commerce."
      : "Replace your site's keyword search with AI semantic search: it understands intent, finds the right content, converts better. On written quote.",
    alternates: { fr: c.pathFr, en: c.pathEn },
  });
  // Refonte 2027 : mêmes title, description et canonique ; seulement `noindex` en aperçu admin.
  return (await pageNouvelle("sites-web-gabarit", locale))
    ? avecApercu("sites-web-gabarit", meta)
    : meta;
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement) si la clé vaut « nouvelle » ou en aperçu admin. L'ancien code suit, inchangé.
  if (await pageNouvelle("sites-web-gabarit", locale)) {
    const { CorpsGabarit2027 } = await import("../_v2027/Corps");
    return (
      <>
        <CorpsGabarit2027 slug={SLUG} />
        {/* Infographies reçues pour cette page — sous la page, avant le glossaire lié. */}
        <InfographiesDeLaPage
          chemin="/fr/sites-web-augmentes/recherche-semantique"
          locale={locale}
        />
        <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
      </>
    );
  }
  return (
    <>
      <SitesWebLandingPage slug={SLUG} locale={locale as Locale} />
      {/* Infographies reçues pour cette page — sous la page, avant le glossaire lié. */}
      <InfographiesDeLaPage chemin="/fr/sites-web-augmentes/recherche-semantique" locale={locale} />
      <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
    </>
  );
}
