/**
 * Listing des formations PAR SECTEUR D'ACTIVITÉ — /formations/secteurs
 * (refonte 2026-07-19).
 *
 * Remplace l'axe durée (/formations/duree/*, supprimé + 301 → hub). Public/live,
 * contenu 100 % FR (EN 301→FR). Prix publics dérivés de la matrice pricing.ts.
 * NB : distinct de la verticale racine /secteurs/[secteur] (pages sectorielles
 * marketing) — ici, uniquement le catalogue de formations.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";

import { routing, type Locale } from "@/i18n/routing";
import { FormationCategorieListing } from "@/components/formations/FormationCategorieListing";
import {
  getFormationsV2ByCategorie,
  getFormationV2EntryPrice,
} from "@/content/formations/catalog-v2";
import { PRIX_PUBLICS_AFFICHES, formatMontantPublic } from "@/content/pricing";
import { buildProductMetadata } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

export const revalidate = 3600;

interface PageParams {
  locale: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("formations-secteurs", locale)) {
    return avecApercu(
      "formations-secteurs",
      await (await import("./_v2027/meta-2027")).metaSecteurs2027(),
    );
  }
  const formations = getFormationsV2ByCategorie("secteur");
  const prix = formations
    .map((f) => getFormationV2EntryPrice(f))
    .filter((p): p is number => typeof p === "number");
  const min = prix.length ? Math.min(...prix) : undefined;
  return buildProductMetadata({
    locale,
    path: "/formations/secteurs",
    title:
      locale === "fr"
        ? "Formation IA par secteur : santé, BTP… · Axion-IA.com"
        : "Industry-specific AI trainings · Axion-IA.com",
    description:
      locale === "fr"
        ? `${formations.length} formations IA par secteur, de la santé au BTP, du commerce à la banque. Vos équipes repartent avec des usages concrets. ${PRIX_PUBLICS_AFFICHES && typeof min === "number" ? `Par groupe, dès ${formatMontantPublic(min, "fr")}.` : "Sur devis, par groupe."}`
        : `${formations.length} industry-specific AI trainings — healthcare, construction, real estate, retail, hospitality, industry, transport & logistics, banking & insurance. In-house, priced per group.`,
  });
}

export default async function FormationsSecteursPage({ params }: { params: Promise<PageParams> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("formations-secteurs", locale)) {
    const { CorpsSecteurs2027 } = await import("./_v2027/CorpsSecteurs");
    return (
      <>
        <CorpsSecteurs2027 />
        <InfographiesDeLaPage chemin="/fr/formations/secteurs" locale={locale} />
      </>
    );
  }

  return (
    <>
      <FormationCategorieListing categorie="secteur" locale={locale as Locale} />
      {/* Infographies reçues pour cette page — sous le listing (son CTA est dans le gabarit partagé). */}
      <InfographiesDeLaPage chemin="/fr/formations/secteurs" locale={locale} />
    </>
  );
}
