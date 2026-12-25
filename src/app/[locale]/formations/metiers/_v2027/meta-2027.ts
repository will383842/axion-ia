import type { Metadata } from "next";
import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { buildProductMetadata } from "@/lib/seo";
import { CONFIG_METIERS } from "./contenu-2027";

/** Métadonnées de la liste par métier v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`. */
export async function metaMetiers2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CONFIG_METIERS.chemin,
    title: CONFIG_METIERS.titreMeta,
    description: CONFIG_METIERS.description(getFormationsV2ByCategorie("metier").length),
    seulementFr: true,
  });
}
