/**
 * Métadonnées des pages de cas concrets et des listes (refonte 2027). Français seulement (pas de hreflang « en »).
 * Titre et description sont TIRÉS DU CAS : le titre est posé en absolu (la marque y est déjà quand elle tient).
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";
import { adresseListe, nombreDeFiltres, type Filtres } from "@/lib/cas-concrets/liste";
import {
  cheminCas,
  cheminImageScene,
  descriptionMeta,
  imagePartage,
  titreMeta,
} from "@/lib/cas-concrets/seo";
import type { CasConcret, CasEnrichi } from "@/lib/cas-concrets/types";
import { SITE_URL } from "@/lib/site-url";

import { HUB } from "./textes";

export async function metaCas(cas: CasConcret, enrichi?: CasEnrichi | null): Promise<Metadata> {
  const titre = titreMeta(cas, enrichi);
  const description = descriptionMeta(cas, enrichi);
  const image = imagePartage(cas, enrichi);
  const meta = await buildProductMetadata({
    locale: "fr",
    path: cheminCas(cas.slug),
    title: titre,
    description,
    ogType: "article",
    ogImage: image.url,
    ogImageWidth: image.largeur,
    ogImageHeight: image.hauteur,
    ogImageAlt: image.alt,
    seulementFr: true,
  });
  // La description (résumé du cas ou description enrichie) est reprise EN ENTIER : jamais coupée par « … ».
  return {
    ...meta,
    title: { absolute: titre },
    description,
    openGraph: { ...meta.openGraph, description },
    twitter: { ...meta.twitter, description },
  };
}

export interface VueListe {
  filtres: Filtres;
  page: number;
  /** Noms des filtres posés, dans l'ordre (ex. « Marges », « Bâtiment et travaux »). */
  noms: ReadonlyArray<string>;
}

/** Titre visible et titre d'onglet d'une vue de liste. */
export function titreVue(vue: VueListe): string {
  const base = vue.noms.length > 0 ? `Cas concrets : ${vue.noms.join(", ")}` : "Cas concrets";
  return vue.page > 1 ? `${base}, page ${vue.page}` : base;
}

/**
 * Hub : indexable. Pages suivantes de la liste entière : indexables, canonique sur elles-mêmes.
 * Vues filtrées : `noindex, follow` (les liens restent suivis) tant que le pilote n'a pas tranché leur indexation.
 */
export async function metaListe(vue: VueListe): Promise<Metadata> {
  const estHub = nombreDeFiltres(vue.filtres) === 0 && vue.page === 1;
  const titre = estHub ? HUB.titreMeta : `${titreVue(vue)} · Axion-IA.com`;
  const description = estHub
    ? HUB.descriptionMeta
    : `${titreVue(vue)}. Des exemples types de ce qu'Axion-IA.com met en place pour les TPE, les PME, les associations et les collectivités, partout en France.`;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: adresseListe(vue.filtres, vue.page),
    title: titre,
    description,
    ogType: "website",
    ogImage: `${SITE_URL}${cheminImageScene("reunion")}`,
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: "Illustration : une équipe en réunion devant ses chiffres",
    seulementFr: true,
  });
  const filtree = nombreDeFiltres(vue.filtres) > 0;
  return {
    ...meta,
    title: { absolute: titre },
    ...(filtree ? { robots: { index: false, follow: true } } : {}),
  };
}
