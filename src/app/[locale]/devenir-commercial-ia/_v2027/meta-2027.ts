/**
 * Métadonnées de la landing apporteurs v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page
 * (`/devenir-commercial-ia`), titre et description de la maquette (la commission vient de `pricing.ts`).
 * Les mots-clés de l'ancienne page sont conservés (aucune perte SEO).
 */
import type { Metadata } from "next";

import { buildCommercialKeywords } from "@/content/recrutement/commercial-offer";
import { TUNNEL_FACEBOOK_META } from "@/content/recrutement/tunnel-facebook";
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

/** Titre propre à la page « indépendant » : elle ne reprend pas celui de la page principale. */
const TITRE_META_INDEPENDANT = "Apporteur d’affaires indépendant IA · Axion-IA.com";

/**
 * Métadonnées d'une page annexe (`annexes-2027.ts`), canonique vers elle-même.
 *  - `facebook` (`/apporteur-affaires`) : visible des moteurs de recherche, décision du dirigeant du 24/12/2026.
 *    Son titre et sa description restent ceux de l'ancienne page (`TUNNEL_FACEBOOK_META`), DISTINCTS de ceux de
 *    `/devenir-commercial-ia` : deux pages indexables ne portent jamais le même titre ni la même description.
 *  - `independant` : titre propre, reste en `noindex, follow` (copie de la page principale).
 * Hors français, toujours `noindex, follow` : le texte n'existe qu'en français.
 */
export async function metaAnnexeApporteurs2027(
  annexe: Annexe,
  locale: string = "fr",
): Promise<Metadata> {
  const { title, description } =
    annexe === "facebook"
      ? TUNNEL_FACEBOOK_META
      : { title: TITRE_META_INDEPENDANT, description: DESCRIPTION_META };
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: ANNEXES[annexe].chemin,
      title,
      description,
    })),
    title: { absolute: title },
    description,
    ...(annexe === "independant" || locale !== "fr"
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}
