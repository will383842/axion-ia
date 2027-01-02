/**
 * Page /affiches-ia (FR seulement) : les affiches et flyers d'Axion-IA.com. 404 si
 * `AFFICHES_IA_OUVERTE` (`src/content/affiches.ts`) repasse à `false`. Statique, aucun script client.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";

import { AFFICHES_IA_OUVERTE, CHEMIN_AFFICHES } from "@/content/affiches";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!AFFICHES_IA_OUVERTE || !(await pageNouvelle("affiches", locale))) return {};
  const { metaAffiches2027 } = await import("./_v2027/meta-2027");
  return avecApercu("affiches", await metaAffiches2027());
}

export default async function AffichesPage({ params }: Props) {
  const { locale } = await params;
  if (!AFFICHES_IA_OUVERTE || !hasLocale(routing.locales, locale)) notFound();
  if (locale !== "fr") permanentRedirect(`/fr${CHEMIN_AFFICHES}`);
  setRequestLocale(locale);
  if (!(await pageNouvelle("affiches", locale))) notFound();
  const { CorpsAffiches2027 } = await import("./_v2027/Corps");
  return <CorpsAffiches2027 />;
}
