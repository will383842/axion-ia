/**
 * Métadonnées du Tour France IA v2027. La canonique et l'image de partage restent celles de l'ancienne page ;
 * `robots` est hérité du layout (fermé : `noindex, nofollow`, ouvert : indexable via `TOUR_PUBLIC`).
 */
import type { Metadata } from "next";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export function metaTour2027(base: Metadata): Metadata {
  return {
    ...base,
    title: { absolute: TITRE_META },
    description: DESCRIPTION_META,
    alternates: { canonical: CHEMIN },
    openGraph: { ...base.openGraph, title: TITRE_META, description: DESCRIPTION_META },
    twitter: { ...base.twitter, title: TITRE_META, description: DESCRIPTION_META },
  };
}
