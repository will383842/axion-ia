/**
 * Métadonnées des landings d'annonce v2027. La page reste hors du crawl : `noindex, follow`, sans canonique ni
 * hreflang (100 % du trafic vient de l'annonce). Titre absolu : le gabarit du layout ne rajoute pas la marque.
 */
import type { Metadata } from "next";

import type { PartenaireSource } from "@/content/recrutement/partenaire-landings";

import { CANAUX } from "./contenu-2027";

export function metaAnnonce2027(source: PartenaireSource): Metadata {
  const c = CANAUX[source];
  return {
    title: { absolute: c.titreMeta },
    description: c.descriptionMeta,
    robots: { index: false, follow: true },
  };
}
