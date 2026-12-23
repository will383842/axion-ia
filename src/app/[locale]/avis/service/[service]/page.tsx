/**
 * Facette /avis/service/[service] — avis d'un service Axion-IA.com (indexable).
 * Par OFFRE (7 valeurs, dont Journée IA et Transformation). Ordre chronologique,
 * aucun balisage de note (la note agrégée n'est émise que sur le hub /avis).
 * notFound() si < FACET_MIN_COUNT avis (anti-thin / anti-doorway).
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect } from "next/navigation";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { JsonLd } from "@/components/marketing/JsonLd";
import { buildProductMetadata, buildCollectionPageJsonLd } from "@/lib/seo";
import { getPublishedReviews, getAggregateRating } from "@/server/reviews/queries";
import { FacetReviewsPage } from "@/components/reviews/FacetReviewsPage";
import { FACET_MIN_COUNT, noteGlobaleAffichable } from "@/lib/reviews/config";
import { getOffre } from "@/lib/reviews/offres";
import { offreDepuisAncienSlug, offreDepuisSlug, slugFacetteOffre } from "@/lib/reviews/offre-avis";
import { avisPublies } from "@/server/reviews/presence";

interface Props {
  params: Promise<{ locale: string; service: string }>;
}

export const revalidate = 3600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, service } = await params;
  const offre = offreDepuisSlug(service);
  if (!hasLocale(routing.locales, locale) || !offre) return {};
  const label = getOffre(offre)!.libelle;
  if (await pageNouvelle("avis-facette", locale)) {
    const { metaFacette2027, titreAvecMarque } = await import("../../_v2027/meta-2027");
    const { etatFacette } = await import("../../_v2027/facette-ouverte");
    const etat = await etatFacette({ offre });
    return avecApercu(
      "avis-facette",
      await metaFacette2027({
        path: `/avis/service/${service}`,
        title: titreAvecMarque(`Avis clients ${label}`, `Avis ${label}`),
        description: `Retours d'expérience de clients Axion-IA.com sur nos prestations « ${label} ».`,
        ouverte: etat.ouverte,
      }),
    );
  }
  return buildProductMetadata({
    locale,
    path: `/avis/service/${service}`,
    title: `Avis clients — ${label} · Axion-IA.com`,
    description: `Retours d'expérience de clients Axion-IA.com sur nos prestations « ${label} ».`,
    alternates: { fr: `/avis/service/${service}`, en: `/avis/service/${service}` },
  });
}

export default async function AvisServiceFacetPage({ params }: Props) {
  // Règle automatique (src/content/preuves-sociales.ts) : 404 tant qu'aucun avis
  // n'est publié. Le 404 est mis en cache ISR (revalidate) puis régénéré : la
  // page revient seule au premier avis publié, sans redéploiement.
  if (!(await avisPublies())) notFound();
  const { locale, service } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const offre = offreDepuisSlug(service);
  if (!offre) {
    // Anciens liens (valeur d'ancienne ligne de service) : on suit vers la nouvelle facette.
    const ancienne = offreDepuisAncienSlug(service);
    if (ancienne) permanentRedirect(`/${locale}/avis/service/${slugFacetteOffre(ancienne)}`);
    notFound();
  }
  setRequestLocale(locale);

  const [reviews, aggBrut] = await Promise.all([
    getPublishedReviews({ offre, pageSize: 48, sort: "recent" }),
    getAggregateRating({ offre }),
  ]);
  // Note de la facette (affichée, jamais balisée) seulement à partir de 5 avis.
  const agg = noteGlobaleAffichable(aggBrut);
  if (reviews.total < FACET_MIN_COUNT) notFound();

  const label = getOffre(offre)!.libelle;

  if (await pageNouvelle("avis-facette", locale)) {
    const { CorpsFacette2027 } = await import("../../_v2027/CorpsFacette");
    return (
      <CorpsFacette2027
        genre="service"
        repere={label}
        etiquette="Avis par prestation"
        titre={{ avant: "Avis clients ", accent: label }}
        intro={`Ce que disent les clients d'Axion-IA.com de nos prestations « ${label} ».`}
        nom={label}
        chemin={`/avis/service/${service}`}
        avis={reviews.items}
        total={reviews.total}
      />
    );
  }

  return (
    <>
      <JsonLd
        data={buildCollectionPageJsonLd({
          locale,
          path: `/avis/service/${service}`,
          name: `Avis clients — ${label}`,
          description: `Avis clients sur le service ${label} d'Axion-IA.com.`,
        })}
      />
      <FacetReviewsPage
        eyebrow="Avis par service"
        title="Avis clients"
        titleEm={label}
        description={`Ce que disent les clients d'Axion-IA.com de nos prestations « ${label} ».`}
        answerQuestion={`Que pensent les clients du service ${label} d'Axion-IA.com ?`}
        answerText={
          agg
            ? `Le service « ${label} » d'Axion-IA.com obtient une note moyenne de ${agg.ratingValue.toLocaleString("fr-FR", { minimumFractionDigits: 1 })}/5 sur ${agg.reviewCount} avis clients.`
            : `Retrouvez les retours d'expérience des clients d'Axion-IA.com sur le service « ${label} ».`
        }
        breadcrumbLabel={label}
        breadcrumbHref={`/avis/service/${service}`}
        reviews={reviews.items}
        agg={agg}
      />
    </>
  );
}
