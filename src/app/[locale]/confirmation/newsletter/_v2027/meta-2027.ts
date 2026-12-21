/**
 * Métadonnées de « Confirmation de la lettre » v2027 : `noindex, nofollow` ET `referrer: no-referrer` (l'URL porte le jeton :
 * un clic sortant ne doit pas le transmettre), comme l'ancienne page. Aucun JSON-LD.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaConfirmationNewsletter2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
  return { ...meta, robots: { index: false, follow: false }, referrer: "no-referrer" };
}
