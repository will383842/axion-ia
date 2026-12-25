import type { Metadata } from "next";
import type { StackTool } from "@/content/stack-ia";
import { buildProductMetadata } from "@/lib/seo";
import { descriptionOutil2027, titreOutil2027 } from "./contenu-2027";

/** Métadonnées d'une fiche outil v2027 : canonique et hreflang de l'ancienne page, title et description de la fiche SEO. */
export async function metaOutil2027(tool: StackTool): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: `/stack-ia/${tool.id}`,
    title: titreOutil2027(tool),
    description: descriptionOutil2027(tool),
    alternates: { fr: `/stack-ia/${tool.id}`, en: `/ai-stack/${tool.id}` },
  });
}
