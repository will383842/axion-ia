import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { DEMANDE } from "./contenu-2027";

/** Métadonnées de la demande v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`. */
export async function metaDemande2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: DEMANDE.chemin,
    title: DEMANDE.titreMeta,
    description: DEMANDE.description,
    seulementFr: true,
  });
}
