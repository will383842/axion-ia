// Page /fr/catalogue : le catalogue 2027, à lire en ligne (REFONTE-562). L'adresse est imprimée sur le papier déjà
// distribué (QR code et `axion-ia.com/catalogue`) : elle ne doit jamais changer.
//
// L'ancien feuilletoir (logo de certification, prix par offre) n'est plus rendu : la page ne montre ni l'un ni l'autre,
// elle ne dépend donc plus de la certification ni de l'affichage des prix. Retour arrière d'un mot : remettre la clé
// `catalogue` à « ancienne » (`src/lib/refonte/pages.ts`), l'adresse renvoie alors vers /fr/formations.
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

export const revalidate = 3600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!(await pageNouvelle("catalogue", locale))) return {};
  const { metaCatalogue2027 } = await import("./_v2027/meta-2027");
  return avecApercu("catalogue", await metaCatalogue2027());
}

export default async function CataloguePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  // Page en français seulement.
  if (locale !== "fr") permanentRedirect("/fr/catalogue");
  if (!(await pageNouvelle("catalogue", locale))) redirect("/fr/formations");
  setRequestLocale(locale);
  const { CorpsCatalogue2027 } = await import("./_v2027/Corps");
  return <CorpsCatalogue2027 />;
}
