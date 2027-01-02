/**
 * Métadonnées du « Score IA TPE-PME » v2027 : title et description de la FICHE-SEO, `index, follow` (outil citable, comme
 * l'ancienne page). Le titre porte déjà la marque : `{ absolute }` évite que le gabarit la ré-appose.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";

export async function metaDiagnostic2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
  return { ...meta, title: { absolute: TITRE_META }, robots: ROBOTS_INDEXABLE };
}
