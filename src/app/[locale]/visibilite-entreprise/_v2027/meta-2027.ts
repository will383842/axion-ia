/** Métadonnées de « Visibilité entreprise » v2027 : titre raccourci (la marque y figure déjà, `{ absolute }`), description de la fiche, `index, follow`. */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaVisibilite2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
