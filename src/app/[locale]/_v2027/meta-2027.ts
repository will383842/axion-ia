import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import {
  DESCRIPTION_META,
  OG_EYEBROW,
  OG_IMAGE_ALT,
  NOM_PAGE,
  TITRE,
  resoudre,
} from "./contenu-2027";

/**
 * Métadonnées de l'accueil v2027 : mêmes fabrique, canonique, hreflang (`fr` + `x-default`) et Open Graph que
 * l'ancienne page (`buildProductMetadata`) ; seuls le title et la description changent (FICHE-SEO v4).
 */
export async function metaAccueil2027(): Promise<Metadata> {
  return {
    ...(await buildProductMetadata({
      locale: "fr",
      path: "/",
      title: NOM_PAGE,
      description: resoudre(DESCRIPTION_META),
      alternates: { fr: "/", en: "/" },
      ogEyebrow: OG_EYEBROW,
      ogImageAlt: OG_IMAGE_ALT,
    })),
    title: { absolute: TITRE },
  };
}
