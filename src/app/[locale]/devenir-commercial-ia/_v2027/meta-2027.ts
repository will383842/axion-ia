/**
 * Métadonnées de la landing apporteurs v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page
 * (`/devenir-commercial-ia`), titre et description de la maquette (la commission vient de `pricing.ts`).
 * Les mots-clés de l'ancienne page sont conservés (aucune perte SEO).
 */
import type { Metadata } from "next";

import { buildCommercialKeywords } from "@/content/recrutement/commercial-offer";
import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

/** `financementAffichable` vient de `page.tsx` (seule surface autorisée à lire le drapeau Qualiopi : cloisonnement). */
export async function metaLandingApporteurs2027(financementAffichable: boolean): Promise<Metadata> {
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: CHEMIN,
      title: TITRE_META,
      description: DESCRIPTION_META,
    })),
    title: { absolute: TITRE_META },
    keywords: buildCommercialKeywords({ financementAffichable }),
  };
}
