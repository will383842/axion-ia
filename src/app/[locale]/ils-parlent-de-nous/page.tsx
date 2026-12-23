import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { PASSAGES, passagesVisibles } from "@/content/ils-parlent-de-nous";

/**
 * « Ils parlent de nous » (hub), page NOUVELLE de la refonte 2027.
 * ROUTE FERMÉE : tant que la clé `ils-parlent-de-nous` vaut « ancienne », 404 (sauf aperçu admin) ; même ouverte,
 * 404 tant qu'il n'existe aucun passage réel (décision D5). Hors `routing.pathnames` et hors sitemap jusqu'à la bascule.
 */
interface Props {
  params: Promise<{ locale: string }>;
}

export const revalidate = 3600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (!(await pageNouvelle("ils-parlent-de-nous", locale)))
    return { robots: { index: false, follow: false } };
  const { metaHub2027 } = await import("./_v2027/meta-2027");
  return avecApercu("ils-parlent-de-nous", await metaHub2027(passagesVisibles(PASSAGES).length));
}

export default async function IlsParlentDeNousPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!(await pageNouvelle("ils-parlent-de-nous", locale))) notFound();
  const passages = passagesVisibles(PASSAGES);
  // Clé ouverte au public mais aucun passage réel : fermée (D5). L'aperçu admin (clé « ancienne ») voit l'état vide.
  const { REFONTE } = await import("@/lib/refonte/pages");
  if ((REFONTE.pages["ils-parlent-de-nous"] as string) === "nouvelle" && passages.length === 0)
    notFound();
  const { CorpsIlsParlentDeNous2027 } = await import("./_v2027/Corps");
  return <CorpsIlsParlentDeNous2027 passages={passages} />;
}
