/** Métadonnées de `/fr/affiches-ia` : titre absolu, français seulement, image de partage = vue d'ensemble. */
import type { Metadata } from "next";

import { CHEMIN_AFFICHES, DOSSIER_AFFICHES, VUE_ENSEMBLE } from "@/content/affiches";
import { SITE_URL, buildProductMetadata } from "@/lib/seo";

import { DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaAffiches2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_AFFICHES,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN_AFFICHES, en: CHEMIN_AFFICHES },
    seulementFr: true,
    ogImage: `${SITE_URL}${DOSSIER_AFFICHES}/${VUE_ENSEMBLE.fichier}.jpg`,
    ogImageWidth: VUE_ENSEMBLE.largeur,
    ogImageHeight: VUE_ENSEMBLE.hauteur,
    ogImageAlt: VUE_ENSEMBLE.alt,
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
