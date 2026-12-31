import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { SitesWebLandingPage } from "@/components/services/sites-web/SitesWebLandingPage";
import { getSitesWeb } from "@/content/sites-web";
import { buildProductMetadata } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import { termesPourOffre } from "@/content/maillage-glossaire";

const SLUG = "sans-refonte" as const;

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
      ? "Ajouter l’IA à son site sans refonte · Axion-IA.com"
      : "Add AI to your site without rebuild · Axion-IA.com",
    description: isFr
      ? "Vous voulez l’IA sur votre site, pas un nouveau site. Nous ajoutons un assistant, une recherche ou des tâches automatiques, sans casser ce qui marche."
      : "Graft AI (chatbot, search, automation) onto your existing site, on any stack — no rebuild, in a few weeks. On written quote.",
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
        <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
      </>
    );
  }
  return (
    <>
      <SitesWebLandingPage slug={SLUG} locale={locale as Locale} />
      <TermesGlossaireLies locale={locale} termes={termesPourOffre("sites-web", SLUG)} />
    </>
  );
}
