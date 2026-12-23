import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { donneesSituation, situationsOuvertes } from "@/lib/cas-concrets/situations-publication";

import { metaSituation } from "../_page/meta";
import { PageSituation } from "../_page/PageSituation";

/**
 * Page d'une SITUATION du dirigeant : `/fr/cas-concrets/situations/<slug>`. Français seulement, statique.
 * ROUTE FERMÉE par défaut : seules les situations ouvertes sont construites, toute autre adresse répond 404.
 */
interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return situationsOuvertes().map((s) => ({ locale: "fr", slug: s.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const donnees = locale === "fr" ? donneesSituation(slug) : null;
  return donnees ? metaSituation(donnees.situation) : { robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  const donnees = locale === "fr" ? donneesSituation(slug) : null;
  if (!donnees) notFound();
  setRequestLocale(locale);
  return <PageSituation {...donnees} />;
}
