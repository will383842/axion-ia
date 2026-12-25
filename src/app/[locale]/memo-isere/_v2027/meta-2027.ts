/**
 * Métadonnées de « Le Mémo de l'Isère » v2027 : titre et description de la fiche (aucun montant : la maquette n'en affiche
 * pas), `index, follow` comme l'ancienne page (l'URL figure dans une annonce déjà publiée). Le titre porte déjà la marque.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaMemoIsere2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
  });
  return { ...meta, title: { absolute: TITRE_META } };
}
