// Offre notée par un avis : lecture unique pour toutes les surfaces publiques (lot L2, M01).
// `offre` (7 valeurs) l'emporte ; à défaut on retombe sur l'ancienne `service_line`
// (avis déposés avant le socle, ou par l'ancienne application). Fichier PUR.

import type { ServiceSector } from "../../../prisma/generated/client";
import { OFFRES, OFFRE_VALUES, getOffre, type OffreAvis } from "./offres";

/** Offre déduite de l'ancienne ligne de service (« implementations » → mise en place). */
const OFFRE_PAR_LIGNE: Readonly<Record<ServiceSector, OffreAvis>> = {
  audits: "audit",
  interventions_formations: "formation",
  implementations: "implementation",
  un_a_un: "un_a_un",
  sites_web_augmentes: "site_web",
};

export function offreDeAvis(r: {
  offre?: string | null;
  serviceLine?: ServiceSector | string | null;
}): OffreAvis | undefined {
  const direct = getOffre(r.offre);
  if (direct) return direct.value;
  return r.serviceLine ? OFFRE_PAR_LIGNE[r.serviceLine as ServiceSector] : undefined;
}

/** Ancienne ligne de service qui correspond à une offre (pour lire les avis sans `offre`). */
export function ligneDeOffre(offre: OffreAvis): ServiceSector | undefined {
  // Une ligne ne se mappe en repli que sur UNE offre : `implementations` → mise en place.
  return (Object.entries(OFFRE_PAR_LIGNE) as [ServiceSector, OffreAvis][]).find(
    ([, o]) => o === offre,
  )?.[0];
}

export interface FacetteOffre {
  readonly offre: OffreAvis;
  /** Segment d'URL : /avis/service/<slug>. */
  readonly slug: string;
}

export const FACETTES_OFFRE: readonly FacetteOffre[] = OFFRES.map((o) => ({
  offre: o.value,
  slug: o.value.replace(/_/g, "-"),
}));

export function slugFacetteOffre(offre: OffreAvis): string {
  return offre.replace(/_/g, "-");
}

export function offreDepuisSlug(slug: string): OffreAvis | undefined {
  return FACETTES_OFFRE.find((f) => f.slug === slug)?.offre;
}

/** Anciens liens /avis/service/<valeur ServiceSector> : renvoyés vers la nouvelle facette. */
export function offreDepuisAncienSlug(slug: string): OffreAvis | undefined {
  return Object.prototype.hasOwnProperty.call(OFFRE_PAR_LIGNE, slug)
    ? OFFRE_PAR_LIGNE[slug as ServiceSector]
    : undefined;
}

export { OFFRE_VALUES };
