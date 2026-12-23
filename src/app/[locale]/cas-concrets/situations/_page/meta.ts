/** Métadonnées d'une page de situation : titre, description et image TIRÉS DU CONTENU. Français seulement. */
import type { Metadata } from "next";

import type { Situation } from "@/lib/cas-concrets/situations";
import { cheminSituation, imageSituation, titreSituation } from "@/lib/cas-concrets/situations-seo";
import { buildProductMetadata } from "@/lib/seo";

export async function metaSituation(s: Situation): Promise<Metadata> {
  const titre = titreSituation(s);
  const description = s.meta_description;
  const image = imageSituation(s);
  const meta = await buildProductMetadata({
    locale: "fr",
    path: cheminSituation(s.slug),
    title: titre,
    description,
    ogType: "website",
    ogImage: image.url,
    ogImageWidth: image.largeur,
    ogImageHeight: image.hauteur,
    ogImageAlt: image.alt,
    seulementFr: true,
  });
  // La description est reprise EN ENTIER : jamais coupée par « … ».
  return {
    ...meta,
    title: { absolute: titre },
    description,
    openGraph: { ...meta.openGraph, description },
    twitter: { ...meta.twitter, description },
  };
}
