/**
 * Métadonnées de la landing apporteurs v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page
 * (`/devenir-commercial-ia`), titre et description de la maquette (la commission vient de `pricing.ts`).
 * Les mots-clés de l'ancienne page sont conservés (aucune perte SEO).
 */
import type { Metadata } from "next";

import { buildCommercialKeywords } from "@/content/recrutement/commercial-offer";
import { buildProductMetadata } from "@/lib/seo";

import { ANNEXES, type Annexe } from "./annexes-2027";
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

/**
 * Métadonnées d'une page annexe (`annexes-2027.ts`) : titre et description de la maquette, `noindex, follow` comme
 * l'ancienne page (la page principale garde seule le référencement). La page « indépendant » garde sa canonique vers
 * elle-même ; la page Facebook n'en posait pas et n'en pose toujours pas. Aucun mot-clé (pages non indexées).
 */
export async function metaAnnexeApporteurs2027(annexe: Annexe): Promise<Metadata> {
  const propres: Metadata = {
    title: { absolute: TITRE_META },
    description: DESCRIPTION_META,
    robots: { index: false, follow: true },
  };
  if (annexe === "facebook") return propres;
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: ANNEXES[annexe].chemin,
      title: TITRE_META,
      description: DESCRIPTION_META,
    })),
    ...propres,
  };
}
