import type { Metadata } from "next";
import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { buildProductMetadata } from "@/lib/seo";
import { CONFIG_SECTEURS } from "./contenu-2027";

/** Métadonnées de la liste par secteur v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`. */
export async function metaSecteurs2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CONFIG_SECTEURS.chemin,
    title: CONFIG_SECTEURS.titreMeta,
    description: CONFIG_SECTEURS.description(getFormationsV2ByCategorie("secteur").length),
    seulementFr: true,
  });
}
