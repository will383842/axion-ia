/**
 * Métadonnées des pages Implantations v2027 : MÊMES URL, canoniques, hreflang, titres et descriptions que les anciennes
 * pages (aucune perte SEO ; les textes viennent de `journee-ia-locale`, déjà testés). Statut d'indexation INCHANGÉ :
 * région `noindex` du jeu de données ; ville sans texte rédigé ou hors cohorte = `noindex, follow`.
 */
import type { Metadata } from "next";

import { getRegion } from "@/content/regions";
import { isVilleIndexable } from "@/content/villes";
import {
  TITRE_HUB,
  descriptionRegion,
  descriptionVille,
  titreRegion,
  titreVille,
} from "@/content/villes/journee-ia-locale";
import type { Ville } from "@/content/villes";
import { remplacerJetons } from "@/content/journee-ia-commun";
import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_IMPLANTATIONS, HUB } from "./contenu-2027";

export async function metaHub(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN_IMPLANTATIONS,
    title: TITRE_HUB,
    description: remplacerJetons(HUB.descriptionMeta),
    alternates: { fr: CHEMIN_IMPLANTATIONS, en: "/locations" },
  });
}

export async function metaRegion(slug: string): Promise<Metadata> {
  const region = getRegion(slug);
  if (!region) return {};
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `${CHEMIN_IMPLANTATIONS}/${region.slug}`,
    title: titreRegion(region),
    description: descriptionRegion(region),
    alternates: { fr: `${CHEMIN_IMPLANTATIONS}/${region.slug}`, en: `/locations/${region.slug}` },
  });
  return region.noindex ? { ...meta, robots: { index: false, follow: true } } : meta;
}

export async function metaVille(ville: Ville): Promise<Metadata> {
  const region = getRegion(ville.region);
  if (!region) return {};
  const chemin = `${CHEMIN_IMPLANTATIONS}/${region.slug}/${ville.slug}`;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: chemin,
    title: titreVille(ville),
    description: descriptionVille(ville),
    alternates: { fr: chemin, en: `/locations/${region.slug}/${ville.slug}` },
    ogImage: `/api/og/ville/${ville.slug}`,
    ogImageWidth: 1200,
    ogImageHeight: 675,
    ogImageAlt: `Axion-IA.com à ${ville.nameFr} : carte de France aux couleurs de la charte.`,
  });
  if (!ville.copy || !isVilleIndexable(ville.slug)) {
    return { ...meta, robots: { index: false, follow: true } };
  }
  return meta;
}
