/**
 * Listing des formations PAR MÉTIER — /formations/metiers (refonte 2026-07-19).
 *
 * Remplace l'axe durée (/formations/duree/*, supprimé + 301 → hub). Public/live,
 * contenu 100 % FR (EN 301→FR). Prix publics dérivés de la matrice pricing.ts.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  if (await pageNouvelle("formations-metiers", locale)) {
    return avecApercu(
      "formations-metiers",
      await (await import("./_v2027/meta-2027")).metaMetiers2027(),
    );
  }
  const formations = getFormationsV2ByCategorie("metier");
  const prix = formations
    .map((f) => getFormationV2EntryPrice(f))
    .filter((p): p is number => typeof p === "number");
  const min = prix.length ? Math.min(...prix) : undefined;
  return buildProductMetadata({
    locale,
    path: "/formations/metiers",
    title:
      locale === "fr"
        ? "Formation IA par métier, sur vos tâches · Axion-IA.com"
        : "Role-specific AI trainings · Axion-IA.com",
    description:
      locale === "fr"
        ? `${formations.length} formations IA par métier : RH, marketing, ventes, finance, juridique, production, achats, relation client, IT. Usages concrets. ${PRIX_PUBLICS_AFFICHES && typeof min === "number" ? `Par groupe, dès ${formatMontantPublic(min, "fr")}.` : "Sur devis."}`
        : `${formations.length} role-specific AI trainings — HR, marketing, sales, finance, legal, operations, procurement, customer service, IT. In-house, priced per group.`,
  });
}

export default async function FormationsMetiersPage({ params }: { params: Promise<PageParams> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("formations-metiers", locale)) {
    const { CorpsMetiers2027 } = await import("./_v2027/CorpsMetiers");
    return <CorpsMetiers2027 />;
  }

  return <FormationCategorieListing categorie="metier" locale={locale as Locale} />;
}
