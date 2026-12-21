// « L'IA pour <public> » (/fr/pour/tpe, pme, eti, grands-groupes, associations, administrations, federations).
//
// Page neuve de la refonte 2027 : elle n'existe qu'en version v2027, derrière l'interrupteur de sa clé
// (`REFONTE.pages["pour-<public>"]`). Clé à « ancienne » : 404 pour le public, aperçu admin seulement (noindex).
// Statique, serveur seulement (aucun JavaScript client, aucune base). La langue anglaise est désactivée (proxy).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";

import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

import { SLUGS_POUR, clePourOuNull } from "./cles";

export const revalidate = 3600;
export const dynamicParams = false;

interface Props {
  params: Promise<{ locale: string; public: string }>;
}

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => SLUGS_POUR.map((p) => ({ locale, public: p })));
}

/** L'aperçu ne doit jamais casser la page publique : s'il ne peut pas être lu, la page reste éteinte. */
async function allumee(cle: NonNullable<ReturnType<typeof clePourOuNull>>, locale: string) {
  try {
    return await pageNouvelle(cle, locale);
  } catch {
    return false;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, public: slug } = await params;
  const cle = clePourOuNull(slug);
  if (!hasLocale(routing.locales, locale) || !cle) return {};
  if (!(await allumee(cle, locale))) return { robots: { index: false, follow: false } };
  const { metaPour } = await import("./_v2027/meta-2027");
  return avecApercu(cle, await metaPour(slug));
}

export default async function PagePour({ params }: Props) {
  const { locale, public: slug } = await params;
  const cle = clePourOuNull(slug);
  if (!hasLocale(routing.locales, locale) || !cle) notFound();
  setRequestLocale(locale);
  if (!(await allumee(cle, locale))) notFound();
  const { CorpsPour2027 } = await import("./_v2027/CorpsPour");
  return <CorpsPour2027 slug={slug} />;
}
