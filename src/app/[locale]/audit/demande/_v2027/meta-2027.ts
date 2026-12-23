/** Métadonnées de la demande d'audit IA v2027 : même URL, même canonique, mêmes hreflang que l'ancienne page. */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_DEMANDE, DEMANDE } from "../../_v2027/contenu-2027";

export async function metaAuditDemande2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN_DEMANDE,
    title: DEMANDE.titreMeta,
    description: DEMANDE.descriptionMeta,
    alternates: { fr: CHEMIN_DEMANDE, en: "/audit/request" },
    ogImageAlt: DEMANDE.ogAlt,
  });
}
