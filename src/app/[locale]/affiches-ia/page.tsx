/**
 * Page /affiches-ia (FR seulement) : les affiches et flyers d'Axion-IA.com. ÉTEINTE : 404 tant que
 * `AFFICHES_IA_OUVERTE` (`src/content/affiches.ts`) est à `false`. Statique, aucun script client.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";

import { AFFICHES_IA_OUVERTE, CHEMIN_AFFICHES } from "@/content/affiches";
import { routing } from "@/i18n/routing";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!AFFICHES_IA_OUVERTE || locale !== "fr") return { robots: { index: false, follow: false } };
  const { metaAffiches2027 } = await import("./_v2027/meta-2027");
  return metaAffiches2027();
}

export default async function AffichesPage({ params }: Props) {
  const { locale } = await params;
  if (!AFFICHES_IA_OUVERTE || !hasLocale(routing.locales, locale)) notFound();
  if (locale !== "fr") permanentRedirect(`/fr${CHEMIN_AFFICHES}`);
  setRequestLocale(locale);
  const { CorpsAffiches2027 } = await import("./_v2027/Corps");
  return <CorpsAffiches2027 />;
}
