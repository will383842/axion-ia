/**
 * Page /retrouvez (FR seulement) : « Retrouvez Axion-IA.com », fiches, réseaux et technologies, créée par la refonte 2027.
 * Fermée (404) tant que la clé d'interrupteur n'est pas « nouvelle » ; l'aperçu admin la montre en `noindex`.
 * Statique : aucun accès à la base, aucun script client.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import type { PageRefonte } from "@/lib/refonte/pages";

/** Clé proposée, absente de `pages.ts` (réservé) : page fermée tant qu'elle n'est pas « nouvelle ». Même valeur que `CLE` de `_v2027`. */
const CLE = "retrouvez" as PageRefonte;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle(CLE, locale)) {
    const { metaRetrouvez2027 } = await import("./_v2027/meta-2027");
    return avecApercu(CLE, await metaRetrouvez2027());
  }
  return { robots: { index: false, follow: false } };
}

export default async function RetrouvezPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!(await pageNouvelle(CLE, locale))) notFound();
  const { CorpsRetrouvez2027 } = await import("./_v2027/Corps");
  return <CorpsRetrouvez2027 />;
}
