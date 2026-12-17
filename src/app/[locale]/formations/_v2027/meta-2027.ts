import type { Metadata } from "next";
import { partageCarte } from "@/lib/images/cartes";
import { SITE_URL, buildProductMetadata } from "@/lib/seo";
import { HUB } from "./contenu-2027";
import { preparerFiche } from "./fiche-donnees";

/** Métadonnées du hub v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`. */
export async function metaFormations2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: "/formations",
    title: HUB.titreMeta,
    description: HUB.description,
    seulementFr: true,
    ...partageCarte("formations-ia", SITE_URL),
  });
}

/** Métadonnées d'une fiche v2027 (titre et description du catalogue, durées retirées). */
export async function metaFiche2027(slug: string): Promise<Metadata> {
  const d = preparerFiche(slug);
  if (!d) return {};
  return buildProductMetadata({
    locale: "fr",
    path: `/formations/${d.slug}`,
    title: d.metaTitre,
    description: d.metaDescription,
    seulementFr: true,
  });
}
