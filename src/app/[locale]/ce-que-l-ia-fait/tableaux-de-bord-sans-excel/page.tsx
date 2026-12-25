import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

/**
 * Cas « Vos chiffres à jour, sans recopier Excel » (page pilote), page NOUVELLE de la refonte 2027.
 * ROUTE FERMÉE : tant que la clé `cas-usage` vaut « ancienne », 404 (sauf aperçu admin, qui la voit en `noindex`).
 * Hors `routing.pathnames` et hors sitemap jusqu'à la bascule (route inconnue de l'ancien site).
 */
interface Props {
  params: Promise<{ locale: string }>;
}

export const revalidate = 3600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (!(await pageNouvelle("cas-usage", locale)))
    return { robots: { index: false, follow: false } };
  const { metaTableauDeBord2027 } = await import("./_v2027/meta-2027");
  return avecApercu("cas-usage", await metaTableauDeBord2027());
}

export default async function CasUsageTableauxDeBordSansExcelPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!(await pageNouvelle("cas-usage", locale))) notFound();
  const { CorpsTableauDeBord2027 } = await import("./_v2027/Corps");
  return <CorpsTableauDeBord2027 />;
}
