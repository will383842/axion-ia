/**
 * Kit média et contact presse (refonte 2027) : route NOUVELLE, derrière l'interrupteur « presse ».
 * Tant que la clé vaut « ancienne », la route ne rend que pour l'aperçu admin ; pour le public elle répond 404, comme
 * avant (le segment dynamique `[slug]` ne connaît pas « kit-media »). Elle n'est dans aucun sitemap.
 * Le slug « kit-media » ne doit jamais être donné à un communiqué (il passerait derrière cette route).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

export const revalidate = 86400;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!(await pageNouvelle("presse", locale))) return {};
  const { metaKitMedia2027 } = await import("../_v2027/meta-2027");
  return avecApercu("presse", await metaKitMedia2027());
}

export default async function KitMediaPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await pageNouvelle("presse", locale))) notFound();
  const { CorpsKitMedia2027 } = await import("../_v2027/CorpsKit");
  return <CorpsKitMedia2027 />;
}
