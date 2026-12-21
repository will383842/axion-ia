/**
 * Page /plan-du-site (FR seulement) : plan HTML des pages principales, créé par la refonte 2027.
 * Avant l'allumage de la clé `plan-du-site` la page n'existe pas (404, comme aujourd'hui) ; l'aperçu admin la montre
 * en `noindex`. Statique : aucun accès à la base, aucun script client.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("plan-du-site", locale)) {
    const { metaPlan2027 } = await import("./_v2027/meta-2027");
    return avecApercu("plan-du-site", await metaPlan2027());
  }
  return { robots: { index: false, follow: false } };
}

export default async function PlanDuSitePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!(await pageNouvelle("plan-du-site", locale))) notFound();
  const { CorpsPlan2027 } = await import("./_v2027/Corps");
  return <CorpsPlan2027 />;
}
