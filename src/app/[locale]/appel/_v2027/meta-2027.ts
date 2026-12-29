/**
 * Métadonnées v2027. Écran 1 : `/fr/appel` canonique, indexable ; la porte 2 (`/fr/appel/demande-diagnostic`) reste en
 * `noindex,follow` et canonise vers `/fr/appel` ; écrans 2 et 3 : `noindex,follow`, leur propre titre.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_APPEL, DESCRIPTION_META, TITRE_META, type Porte } from "./contenu-2027";

/** Titre propre à la porte 2 : deux adresses ne portent pas le même titre. */
const TITRE_META_PORTE_DIAGNOSTIC = "Appel : décrivez d’abord votre besoin";

export async function metaAppel2027(porte: Porte): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_APPEL,
    title: porte === "demande-diagnostic" ? TITRE_META_PORTE_DIAGNOSTIC : TITRE_META,
    description: DESCRIPTION_META,
  });
  return porte === "demande-diagnostic"
    ? { ...base, robots: { index: false, follow: true } }
    : base;
}

export const metaReserver2027: Metadata = {
  title: { absolute: "Vos coordonnées | Axion-IA.com" },
  robots: { index: false, follow: true },
};

export const metaConfirme2027: Metadata = {
  title: { absolute: "Votre échange est réservé | Axion-IA.com" },
  robots: { index: false, follow: true },
};

export const metaRappel2027: Metadata = {
  title: { absolute: "On vous rappelle | Axion-IA.com" },
  robots: { index: false, follow: true },
};
