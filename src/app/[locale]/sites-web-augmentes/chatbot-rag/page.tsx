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

const SLUG = "chatbot-rag" as const;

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
      ? "Assistant IA qui répond avec vos documents · Axion-IA.com"
      : "RAG chatbot on your site · Axion-IA.com",
    description: isFr
      ? "Un assistant IA répond à vos visiteurs avec vos documents. Il cite ses sources et passe la main à une personne s’il ne sait pas. Ajouté à votre site."
      : "Graft an AI chatbot grounded in your content onto your site: sourced answers, zero invention, human handover, EU-hosted. Written quote first.",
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
        <InfographiesDeLaPage chemin="/fr/sites-web-augmentes/chatbot-rag" locale={locale} />
        <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
      </>
    );
  }
  return (
    <>
      <SitesWebLandingPage slug={SLUG} locale={locale as Locale} />
      {/* Infographies reçues pour cette page — sous la page, avant le glossaire lié. */}
      <InfographiesDeLaPage chemin="/fr/sites-web-augmentes/chatbot-rag" locale={locale} />
      <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
    </>
  );
}
