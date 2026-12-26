import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { buildProductMetadata } from "@/lib/seo";

/** Présentation du robot de collecte. Française seulement, `noindex`, hors menus et hors plan du site. */
interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (locale !== "fr") return {};
  const meta = await buildProductMetadata({
    locale,
    path: "/robot",
    title: "Notre robot de collecte · Axion-IA.com",
    description:
      "AxionCRM est le robot de collecte d’Axion-IA.com : son nom exact, à quoi il sert, ce qu’il lit et comment refuser son passage sur votre site.",
    alternates: { fr: "/robot", en: "/robot" },
    seulementFr: true,
  });
  return { ...meta, robots: { index: false, follow: false } };
}

export default async function RobotPage({ params }: Props) {
  const { locale } = await params;
  if (locale !== "fr") notFound();
  setRequestLocale(locale);
  const { Robot2027 } = await import("./_v2027/Robot2027");
  return <Robot2027 />;
}
