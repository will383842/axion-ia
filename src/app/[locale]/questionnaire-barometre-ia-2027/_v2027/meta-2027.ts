/** Métadonnées du questionnaire v2027 : `noindex, nofollow` (page diffusée par lien, hors du plan du site), aucun JSON-LD. Canonical vers elle-même. */
import type { Metadata } from "next";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export function metaQuestionnaire2027(): Metadata {
  return {
    title: { absolute: TITRE_META },
    description: DESCRIPTION_META,
    alternates: { canonical: `/fr${CHEMIN}` },
    robots: { index: false, follow: false },
  };
}
