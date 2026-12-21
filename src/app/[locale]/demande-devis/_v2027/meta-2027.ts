/** Métadonnées de « Demande de devis » v2027 : title et description de la FICHE-SEO ; `index, follow` comme l'ancienne page. */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import {
  CHEMIN,
  CHEMIN_CONFIRMATION,
  DESCRIPTION_META,
  DESCRIPTION_META_CONFIRMATION,
  TITRE_META,
  TITRE_META_CONFIRMATION,
} from "./contenu-2027";

export async function metaDemandeDevis2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
}

/** Confirmation : `noindex, follow` (page post-action, aucun signal SEO), comme l'ancienne page. */
export async function metaConfirmationDevis2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_CONFIRMATION,
    title: TITRE_META_CONFIRMATION,
    description: DESCRIPTION_META_CONFIRMATION,
  });
  return { ...meta, robots: { index: false, follow: true } };
}
