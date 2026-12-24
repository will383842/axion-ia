// Route d'embed du widget offres d'emploi — `/[locale]/carrieres/widget`.
//
// Page minimale (layout nu, cf. ./layout.tsx) rendue dans un <iframe>. Pilotée
// par query-params : `variant` (compact|large), `count` (1–12), `theme`
// (light|dark). CSP `frame-ancestors *` + pas de X-Frame-Options sur ce chemin
// (cf. src/lib/csp.ts `isEmbedPath` + src/proxy.ts + next.config.ts).
//
// Stub-safe au build : `listPublishedJobOffers` renvoie [] sous stub.invalid →
// widget rendu vide, repeuplé par ISR revalidate=3600.

import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/seo";
import { isOfferOpen, listPublishedJobOffers } from "@/lib/careers/job-offers";
import { resolveWidgetCity } from "@/lib/careers/city-widget";
import {
  OffersWidget,
  clampOffersCount,
  type OffersWidgetTheme,
  type OffersWidgetVariant,
} from "@/components/careers/OffersWidget";
import { EmbedAutoResize } from "@/components/careers/EmbedAutoResize";
import { pageNouvelle } from "@/lib/refonte/choix";
import type { PageRefonte } from "@/lib/refonte/pages";

/** Clé proposée, absente de `pages.ts` (réservé) : sans elle, la version 2027 ne se voit qu'en aperçu admin. Même valeur que dans `_v2027/cles.ts`. */
const CLE_WIDGET = "carrieres-widget" as PageRefonte;

export const revalidate = 3600;

export const metadata: Metadata = {
  // Titre ABSOLU : le gabarit racine ajouterait « · Axion-IA.com » une seconde fois.
  title: { absolute: "Offres d'emploi · Axion-IA.com" },
  robots: { index: false, follow: false },
};

function parseVariant(raw: string | undefined): OffersWidgetVariant {
  return raw === "compact" ? "compact" : "large";
}

function parseTheme(raw: string | undefined): OffersWidgetTheme {
  return raw === "dark" ? "dark" : "light";
}

interface WidgetPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ variant?: string; count?: string; theme?: string; city?: string }>;
}

export default async function WidgetEmbedPage({ params, searchParams }: WidgetPageProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const sp = await searchParams;
  const variant = parseVariant(sp.variant);
  const theme = parseTheme(sp.theme);
  const count = clampOffersCount(sp.count);
  const city = resolveWidgetCity(sp.city);

  // Une offre pourvue ou expirée ne se propose pas (et ne compte pas) chez un tiers.
  const offers = (await listPublishedJobOffers()).filter((o) => isOfferOpen(o));

  // Refonte 2027 : nouvelle présentation du widget derrière la clé « carrieres-widget ». Mêmes paramètres, mêmes
  // offres, mêmes liens absolus ; la route reste `noindex, nofollow` et encadrable (CSP inchangée).
  if (await pageNouvelle(CLE_WIDGET, locale)) {
    const { CorpsWidgetOffres2027 } = await import("./_v2027/Corps");
    return (
      <CorpsWidgetOffres2027
        offres={offers}
        variante={variant}
        nombre={count}
        theme={theme}
        ville={city}
        baseUrl={SITE_URL}
        apres={<EmbedAutoResize />}
      />
    );
  }

  return (
    <div className="axion-offers-embed-shell relative p-2 sm:p-3">
      {/* H1 lu par les lecteurs d'écran, sans place prise dans le cadre du site hôte. */}
      <h1 className="sr-only">
        {locale === "fr"
          ? `Offres d’emploi Axion-IA.com${city ? ` à ${city}` : ""}`
          : `Axion-IA.com job openings${city ? ` in ${city}` : ""}`}
      </h1>
      <OffersWidget
        locale={locale}
        offers={offers}
        variant={variant}
        count={count}
        theme={theme}
        city={city}
        baseUrl={SITE_URL}
      />
      <EmbedAutoResize />
    </div>
  );
}
