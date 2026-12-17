import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, STATIC_LOCALES } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { PASSAGES, passageParSlug, slugsFiches } from "@/content/ils-parlent-de-nous";

/**
 * Fiche d'un passage riche (vidéo, podcast). Même fermeture que le hub : 404 tant que la clé est « ancienne »
 * (sauf aperçu admin) et tant que le slug n'existe pas dans `src/content/ils-parlent-de-nous.ts` (vide au départ).
 */
interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export const revalidate = 3600;

/** Anti soft-404 : tout slug hors liste répond 404 sans tentative ISR. */
export const dynamicParams = false;

export async function generateStaticParams() {
  return slugsFiches(PASSAGES).flatMap((slug) =>
    STATIC_LOCALES.map((locale) => ({ locale, slug })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const p = passageParSlug(slug, PASSAGES);
  if (!p || !(await pageNouvelle("ils-parlent-de-nous", locale))) {
    return { robots: { index: false, follow: false } };
  }
  const { metaFiche2027 } = await import("../_v2027/meta-2027");
  return avecApercu("ils-parlent-de-nous", await metaFiche2027(p));
}

export default async function FichePassagePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const p = passageParSlug(slug, PASSAGES);
  if (!p || !(await pageNouvelle("ils-parlent-de-nous", locale))) notFound();
  const { CorpsFiche2027 } = await import("../_v2027/CorpsFiche");
  return <CorpsFiche2027 p={p} />;
}
