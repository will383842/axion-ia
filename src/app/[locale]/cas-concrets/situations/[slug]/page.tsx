import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { etatEffectif } from "@/lib/cas-concrets/etat-effectif";
import { toutesLesSituations } from "@/lib/cas-concrets/situations-chargeur";
import { SITUATIONS_ALLUMEES } from "@/lib/cas-concrets/situations-config";
import {
  donneesSituation,
  etatSituations,
  situationsOuvertes,
} from "@/lib/cas-concrets/situations-publication";

import { metaSituation } from "../_page/meta";
import { PageSituation } from "../_page/PageSituation";

/**
 * Page d'une SITUATION du dirigeant : `/fr/cas-concrets/situations/<slug>`. Français seulement.
 * ROUTE FERMÉE par défaut : toute adresse qui n'est pas une situation ouverte répond 404. La construction suit le
 * plancher du code ; une situation complétée par une vague ouverte en base est rendue à la première visite.
 */
interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export const dynamicParams = true;
export const revalidate = 3600;

export function generateStaticParams() {
  return situationsOuvertes().map((s) => ({ locale: "fr", slug: s.slug }));
}

/** Adresse inconnue ou réglage éteint : la base n'est pas lue. Une panne de base LÈVE, jamais un 404. */
async function donnees(locale: string, slug: string) {
  if (locale !== "fr" || !SITUATIONS_ALLUMEES || !casConcretsAllumes()) return null;
  if (!toutesLesSituations().some((s) => s.slug === slug)) return null;
  return donneesSituation(slug, etatSituations(await etatEffectif()));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await donnees(locale, slug);
  return d ? metaSituation(d.situation) : { robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  const d = await donnees(locale, slug);
  if (!d) notFound();
  setRequestLocale(locale);
  return <PageSituation {...d} />;
}
