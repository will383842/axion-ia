/**
 * Métadonnées de « Demande de devis reçue » v2027 : `noindex, follow` (page de remerciement, jamais indexée).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaDemandeDevisConfirmation2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
  return { ...meta, robots: { index: false, follow: true } };
}
