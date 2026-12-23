import type { Metadata } from "next";
import { DESCRIPTION_GALERIE_2027, TITRE_GALERIE_2027 } from "./contenu-2027";

/**
 * Métadonnées du hub nu v2027 : title et description de la fiche SEO, par-dessus celles de l'ancienne page
 * (canonique, hreflang, robots, image de partage restent ceux de la page ; seuls les textes changent).
 */
export function metaHubNu2027(base: Metadata): Metadata {
  const og = base.openGraph;
  return {
    ...base,
    title: { absolute: TITRE_GALERIE_2027 },
    description: DESCRIPTION_GALERIE_2027,
    openGraph: {
      ...(og ?? {}),
      title: TITRE_GALERIE_2027.replace(" · Axion-IA.com", ""),
      description: DESCRIPTION_GALERIE_2027,
    },
  };
}
