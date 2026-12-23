/**
 * Métadonnées d'Audit IA v2027 : même URL, même canonique, mêmes hreflang (fr + x-default) que les anciennes pages
 * (`buildProductMetadata`, `alternates` identiques), titre / description de la FICHE-SEO. Aucun montant (audits sur devis).
 */
import type { Metadata } from "next";

import { AUDIT_TIERS_META } from "@/content/audit-taxonomy";
import { partageCarte } from "@/lib/images/cartes";
import { SITE_URL, buildProductMetadata } from "@/lib/seo";

import { CHEMIN_HUB, HUB, NIVEAUX, type CleNiveau } from "./contenu-2027";

export async function metaAuditHub2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN_HUB,
    title: HUB.titreMeta,
    description: HUB.descriptionMeta,
    alternates: { fr: CHEMIN_HUB, en: CHEMIN_HUB },
    ...partageCarte("audit-ia", SITE_URL),
  });
}

export async function metaAuditNiveau2027(cle: CleNiveau): Promise<Metadata> {
  const n = NIVEAUX[cle];
  const enPath = AUDIT_TIERS_META.find((t) => t.pathFr === n.chemin)?.pathEn ?? n.chemin;
  return buildProductMetadata({
    locale: "fr",
    path: n.chemin,
    title: n.titreMeta,
    description: n.descriptionMeta,
    alternates: { fr: n.chemin, en: enPath },
    ogImageAlt: n.ogAlt,
  });
}
