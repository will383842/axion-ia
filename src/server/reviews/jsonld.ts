// Construction du JSON-LD des avis (Review par fiche + AggregateRating gaté).
//
// Règle E-E-A-T / Google : l'AggregateRating n'est émis que si le nombre d'avis
// publiés atteint AGGREGATE_MIN_COUNT (≥ 5). En-dessous → aucun balisage de note
// agrégée (évite le « données factices »). L'AggregateRating est NICHÉ sur l'entité
// notée (Organization / Service / Course) — forme correcte schema.org.

import { NOM_ENTITE_JSONLD } from "@/lib/brand";
import "server-only";
import { buildReviewJsonLd, SITE_URL } from "@/lib/seo";
import { AGGREGATE_MIN_COUNT } from "@/lib/reviews/config";
import { reviewAuthorName } from "@/lib/reviews/display";
import { datePublicationAffichee } from "@/lib/reviews/dates";
import type { PublicReview, AggregateRatingData } from "./queries";

/**
 * JSON-LD d'un avis pour la fiche `/avis/[slug]` : l'entité notée est TOUJOURS
 * l'Organisation Axion-IA (`@id` du site), avec la `Review` nichée dans `review`.
 * Plus de `Product` ni de `Course` (lot L2). La date publiée est la première
 * publication, jamais la dernière mise à jour.
 */
export function reviewToJsonLd(r: PublicReview) {
  return buildReviewJsonLd({
    authorName: reviewAuthorName(r),
    ratingValue: r.rating,
    reviewBody: r.comment,
    itemReviewed: { type: "Organization", name: NOM_ENTITE_JSONLD },
    datePublished: datePublicationAffichee(r).toISOString(),
  });
}

/** Objet `AggregateRating` niché (null si sous le seuil de publication). */
export function aggregateRatingNode(agg: AggregateRatingData | null) {
  if (!agg || agg.reviewCount < AGGREGATE_MIN_COUNT) return null;
  return {
    "@type": "AggregateRating" as const,
    ratingValue: agg.ratingValue,
    reviewCount: agg.reviewCount,
    bestRating: agg.bestRating,
    worstRating: 1,
  };
}

/** Organization + aggregateRating pour le hub /avis seulement (null si sous le seuil). */
export function orgAggregateJsonLd(agg: AggregateRatingData | null) {
  const ar = aggregateRatingNode(agg);
  if (!ar) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: NOM_ENTITE_JSONLD,
    aggregateRating: ar,
  } as const;
}
