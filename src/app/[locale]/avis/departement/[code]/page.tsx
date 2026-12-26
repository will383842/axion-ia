/**
 * Facette /avis/departement/[code] — avis clients par département (indexable).
 * notFound() si code invalide ou < FACET_MIN_COUNT avis.
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { JsonLd } from "@/components/marketing/JsonLd";
import { buildProductMetadata, buildCollectionPageJsonLd } from "@/lib/seo";
import { getPublishedReviews, getAggregateRating } from "@/server/reviews/queries";
import { FacetReviewsPage } from "@/components/reviews/FacetReviewsPage";
import { FACET_MIN_COUNT, noteGlobaleAffichable } from "@/lib/reviews/config";
import { avisPublies } from "@/server/reviews/presence";

interface Props {
  params: Promise<{ locale: string; code: string }>;
}

export const revalidate = 3600;

/** Code département FR : 1–95, 971–976, 2A/2B. */
function isDeptCode(code: string): boolean {
  return /^(2[AB]|[0-9]{1,3})$/.test(code);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, code } = await params;
  if (!hasLocale(routing.locales, locale) || !isDeptCode(code)) return {};
  if (await pageNouvelle("avis-facette", locale)) {
    const { metaFacette2027, titreAvecMarque } = await import("../../_v2027/meta-2027");
    const { etatFacette } = await import("../../_v2027/facette-ouverte");
    const etat = await etatFacette({ departmentCode: code });
    return avecApercu(
      "avis-facette",
      await metaFacette2027({
        path: `/avis/departement/${code}`,
        title: titreAvecMarque(`Avis clients, département ${code}`),
        description: `Retours d'expérience de clients Axion-IA.com dans le département ${code}.`,
        ouverte: etat.ouverte,
      }),
    );
  }
  return buildProductMetadata({
    locale,
    path: `/avis/departement/${code}`,
    title: `Avis clients Axion-IA.com — département ${code}`,
    description: `Retours d'expérience de clients Axion-IA.com dans le département ${code}.`,
    alternates: { fr: `/avis/departement/${code}`, en: `/avis/departement/${code}` },
  });
}

export default async function AvisDepartementFacetPage({ params }: Props) {
  // Règle automatique (src/content/preuves-sociales.ts) : 404 tant qu'aucun avis
  // n'est publié. Le 404 est mis en cache ISR (revalidate) puis régénéré : la
  // page revient seule au premier avis publié, sans redéploiement.
  if (!(await avisPublies())) notFound();
  const { locale, code } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (!isDeptCode(code)) notFound();
  setRequestLocale(locale);

  const [reviews, aggBrut] = await Promise.all([
    getPublishedReviews({ departmentCode: code, pageSize: 48 }),
    getAggregateRating({ departmentCode: code }),
  ]);
  // Note de la facette seulement à partir de 5 avis (règle de preuves-sociales.ts).
  const agg = noteGlobaleAffichable(aggBrut);
  if (reviews.total < FACET_MIN_COUNT) notFound();

  const label = `Département ${code}`;

  if (await pageNouvelle("avis-facette", locale)) {
    const { CorpsFacette2027 } = await import("../../_v2027/CorpsFacette");
    return (
      <CorpsFacette2027
        genre="departement"
        repere={code}
        etiquette="Avis par département"
        titre={{ avant: "Avis clients du ", accent: label.toLowerCase() }}
        intro={`Les retours d'expérience de clients d'Axion-IA.com dans le ${label.toLowerCase()}.`}
        nom={label}
        chemin={`/avis/departement/${code}`}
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
          path: `/avis/departement/${code}`,
          name: `Avis clients Axion-IA.com — ${label}`,
          description: `Avis clients d'Axion-IA.com dans le ${label.toLowerCase()}.`,
        })}
      />
      <FacetReviewsPage
        eyebrow="Avis par département"
        title="Avis clients —"
        titleEm={label}
        description={`Les retours d'expérience de clients d'Axion-IA.com dans le ${label.toLowerCase()}.`}
        answerQuestion={`Axion-IA.com a-t-il de bons avis dans le ${label.toLowerCase()} ?`}
        answerText={
          agg
            ? `Dans le ${label.toLowerCase()}, Axion-IA.com obtient une note moyenne de ${agg.ratingValue.toLocaleString("fr-FR", { minimumFractionDigits: 1 })}/5 sur ${agg.reviewCount} avis clients.`
            : `Retrouvez les avis des clients d'Axion-IA.com dans le ${label.toLowerCase()}.`
        }
        breadcrumbLabel={label}
        breadcrumbHref={`/avis/departement/${code}`}
        reviews={reviews.items}
        agg={agg}
      />
    </>
  );
}
