import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { AuditDetailPage } from "@/components/sections/AuditDetailPage";
import { JsonLd } from "@/components/marketing/JsonLd";
import { AUDIT_DETAIL_CONFIGS } from "@/content/audit-detail-configs";
import {
  buildProductMetadata,
  buildPageImageGraphJsonLd,
  buildPrimaryImageOfPage,
  buildWebPageJsonLd,
} from "@/lib/seo";
import { TermesGlossaireLies } from "@/components/marketing/TermesGlossaireLies";
import { termesPourOffre } from "@/content/maillage-glossaire";

// Sprint 14.10.8 (Will 2026-05-12) — wrapper Audit Ciblé via template SSOT.
// Remplace /audit/process (renommé selon doctrine pricing.ts AUDIT_TIERS).

const TIER = "audit-cible" as const;

// Aucun montant dans les métadonnées (R5a, décision n°7) : les audits sont sur devis.

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const c = AUDIT_DETAIL_CONFIGS[TIER];
  const isFr = locale === "fr";
  return buildProductMetadata({
    locale,
    path: isFr ? "/audit/cible" : "/audit/targeted",
    title: isFr
      ? `Audit IA d’un service : plan chiffré en main · Axion-IA.com`
      : `Targeted AI audit · 1 department · on request · Axion-IA.com`,
    description: isFr ? (c.metaDescriptionFr ?? c.promiseFr) : c.promiseEn,
    alternates: { fr: "/audit/cible", en: "/audit/targeted" },
  });
}

export default async function AuditCiblePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // ImageObject @graph — Sprint AEO Phase 5 2026-05-28 (Will). Photo équipe
  // + portrait fondateur pour exposition Google Images + AI Overviews sur
  // requêtes « audit IA ciblé département », « audit IA PME 1 service ».
  const c = AUDIT_DETAIL_CONFIGS[TIER];
  const path = isFr ? "/audit/cible" : "/audit/targeted";
  const imagesJsonLd = buildPageImageGraphJsonLd({ locale: loc, path: "/audit/cible" });
  // Nœud WebPage — porteur VALIDE du `speakable` (h1/h2 + réponses) + `primaryImageOfPage`.
  const webPageJsonLd = buildWebPageJsonLd({
    locale: loc,
    path,
    name: isFr
      ? "Audit IA d’un service : un plan chiffré en main"
      : "Targeted AI audit · 1 department · Axion-IA.com",
    description: isFr ? (c.metaDescriptionFr ?? c.promiseFr) : c.promiseEn,
    speakable: true,
    ...(buildPrimaryImageOfPage("/audit/cible")
      ? { extra: { primaryImageOfPage: buildPrimaryImageOfPage("/audit/cible") } }
      : {}),
  });

  return (
    <>
      <AuditDetailPage tier={TIER} locale={loc} />
      <TermesGlossaireLies locale={locale} termes={termesPourOffre("audit", "cible")} />
      <JsonLd data={webPageJsonLd} />
      {imagesJsonLd ? <JsonLd data={imagesJsonLd} /> : null}
    </>
  );
}
